# Orca plugins for inside

Dec 15, 2026 @nate ka

## Summary

31 [Orca](https://github.com/stablyai/orca) plugins fit our research setup and showed no outbound network code. The most useful are the human-review plugins: decision cards, review inboxes and per-commit review.

- **No Hebrew or right-to-left plugin exists.** The 22 language packs cover other languages.
- **Most plugins run their own code.** 811 of 1,080 single-plugin repos are `trusted-worker` ("Full access"); only 169 are data-only (themes, syntax, icons).
- **Nobody has reviewed any community plugin.** Only Orca's 46 official plugins are reviewed.
- **We can make and share our own plugins inside.** A team catalog can live on the inside Git server.

## How we checked

1. Listed every community repo tagged [`orca-plugin`](https://github.com/topics/orca-plugin) on GitHub: 1,145 repos. 1,080 have one plugin; 65 hold several (96 manifests). Added the 46 official plugins from [stablyai/orca-plugins](https://github.com/stablyai/orca-plugins).
2. Read every manifest: execution level, requested capabilities, description.
3. Cloned the source of about 80 candidates and searched it for network calls and local servers. Hits were checked by reading the lines.

"Offline" here means no outbound network code in the plugin's own source. It is not a full security review. Plugins listed on [orca.dev/plugins](https://orca.dev/plugins) without the GitHub tag (for example Workspace Guard) were not checked.

## Picks by use case

All work on Windows. "Level" is how much the plugin may do: sandboxed plugins have network blocked by Orca; `trusted-worker` runs its own code.

| Use | Plugin | What it does for us | Level | Code check | Needs Orca |
| --- | --- | --- | --- | --- | --- |
| Human review | [Decision Gate](https://github.com/Tsdsj/orca-decision-gate) | Agents raise decision cards for a person, through MCP | trusted-worker | MCP server on 127.0.0.1 only | 1.4.276 |
| Human review | [Decision Queue](https://github.com/pghoya2956/decision-queue) | Queued human decisions, one card at a time | trusted-worker | No network code | 1.4.248 |
| Human review | [Agent Inbox](https://github.com/anthony-fp/orca-agent-inbox) | What agents wait on you for | trusted-worker | Local socket only | 1.4.248 |
| Human review | [Needs You Inbox](https://github.com/zhucl1006/orca-needs-you-inbox) | One approval inbox across bots (UI in Chinese) | trusted-worker | No network code | 1.4.248 |
| Human review | [Gate Inbox](https://github.com/unitea1992/orca-extensions) | Stacks pending confirmations (UI in Japanese) | trusted-worker | No network code | 1.4.248 |
| Human review | [Agent Relay](https://github.com/CarlosManuelDiaz/agent-relay) | Read-only review step with a human gate | trusted-worker | No network code | 1.4.248 |
| Human review | [Commit Review](https://github.com/Craig-Franklin/orca-commit-review) | Review agent changes per commit, comments go back to the agent | trusted-worker | Local server on 127.0.0.1; needs Git for Windows | 1.4.220 |
| Human review | [Turn Diff Review](https://github.com/kbjcx/turn-diff-review) | Per-turn diffs with review notes sent to the agent | trusted-worker | No network code | 1.4.291 |
| Tracing | [Claude Trajectory](https://github.com/chrisluo5311/orca-claude-trajectory) | What a Claude Code session did, request by request | trusted-worker | No network code | 1.4.248 |
| Tracing | [Observability](https://github.com/caocuong2404/orca-observability) | Audit trail of prompts, tool calls and terminal output | trusted-worker | No network code | 1.4.248 |
| Tracing | [Threadbrief](https://github.com/naqswell/orca-threadbrief) | Report per session: goal, result, confirmation, next step | trusted-worker | Opens links only | 1.4.268 |
| Tracing | [Pitwall](https://github.com/sonthh/orca-pitwall) | Live context, cost, subagents and tool calls | trusted-worker | Opens links only | 1.4.259 |
| Tracing | [Obsidian Chat Export](https://github.com/gri-i/orca-obsidian-chat-export) | Exports agent chats to Markdown | trusted-worker | No network code | 1.4.259 |
| KB review | [Markdown Diff](https://github.com/Blaylock1988/orca-markdown-diff) | Changed Markdown shown rendered, as a diff | trusted-worker | No outbound calls | 1.4.248 |
| KB review | [Obsidian Notes](https://github.com/moilolon/orca-obsidian-notes) | Browse a folder of notes: tree, search, links | trusted-worker | Opens links only | 1.4.248 |
| KB review | [Project Files](https://github.com/youknowcast/orca-project-file-search) | Search file names and contents | trusted-worker | No network code | 1.4.291 |
| KB review | [Git History](https://github.com/moseoh/orca-git-history) | Commits and side-by-side diffs | trusted-worker | No network code | 1.4.248 |
| Sources | [PDF Annotator](https://github.com/akaganeite/pdf-annotator) | Mark up PDFs, send quotes to the agent | trusted-worker | PDF engine bundled | 1.4.248 |
| Sources | [Office Preview](https://github.com/apple-ouyang/orca-office-preview) | Word, Excel, PowerPoint preview | sandboxed-ui | Network blocked by Orca | 1.4.248 |
| Sources | [Office Studio](https://github.com/crimama/orca-pptx-studio) | View and edit Office files | sandboxed-ui | Network blocked by Orca | 1.4.248 |
| Sources | [Word Document Viewer](https://github.com/stablyai/orca-plugins/tree/main/plugins/docx) (official) | Read .docx with tracked changes and comments | sandboxed-ui | Official, reviewed | — |
| Sources | [Spreadsheet](https://github.com/stablyai/orca-plugins/tree/main/plugins/spreadsheet) (official) | Edit Excel and OpenDocument sheets | sandboxed-ui | Official, reviewed | — |
| Diagrams | [Excalidraw](https://github.com/stablyai/orca-plugins/tree/main/plugins/excalidraw) (official) | Diagrams | sandboxed-ui | Official, reviewed | — |
| Diagrams | [Draw.io](https://github.com/lindoo67/drawio-plugin) | Flowcharts and architecture diagrams | sandboxed-ui | Starts draw.io with offline flags | 1.4.248 |
| Diagrams | [Mermaid Editor](https://github.com/Pr1p/orca-mermaid-editor) | Mermaid diagrams with live preview | sandboxed-ui | Network blocked by Orca | 1.4.245 |
| Safety | [Session Check](https://github.com/brodesigns/orca-session-check) | Uncommitted work and secret-like files | trusted-worker | Local only | 1.4.259 |
| Safety | [Purser](https://github.com/santigamo/orca-purser) | Agents use keys without seeing them | trusted-worker | Local socket | 1.4.248 |
| Usage | [Context Meter](https://github.com/Ellebam/orca-context-meter) | How full each agent's context is | trusted-worker | No network code | 1.4.248 |
| Usage | [Token Monitor](https://github.com/ccyet/orca-token-monitor) | Tokens and speed from local transcripts | trusted-worker | No network code | 1.4.259 |
| Usage | [Skill Usage](https://github.com/brodesigns/orca-skill-usage) | Which skills and MCP servers agents use | trusted-worker | No network code | 1.4.248 |
| Usage | [Session Cockpit](https://github.com/Sorasukiawa/orca-session-cockpit) | Context, tokens and confirmation alerts | trusted-worker | No network code | 1.4.259 |

## Ruled out

| Plugin | Why |
| --- | --- |
| [Agent Scheduler](https://github.com/gook-lab/orca-agent-scheduler) | macOS only |
| [Status Updater](https://github.com/j-nack/orca-status-updater) (Needs Review) | Downloads llama.cpp for Apple Silicon and a Qwen model; no API option; Mac only |
| [local-decider](https://github.com/ziptie-soft/local-decider) | Downloads a 4.8 GB model by default. Its README lists OpenAI-compatible servers as an engine, so it could use an internal API if GLM is reachable as one. It auto-allows routine permission prompts, which needs a decision on human review |
| [ask-form](https://github.com/GabrielVidal1/ask-form-orca) | Calls ask-form.xyz |
| [Agent Report Umlando](https://github.com/0xskars/agent-report-umlando), [Looknme Dam](https://github.com/meteorpark/looknmedam) | Network calls found |
| [Goals for Orca](https://github.com/omarshahine/orca-goals) | Calls api.github.com |
| [Dorca](https://github.com/nurollinsiii/dorca) | Calls openrouter.ai |
| [Choice Pilot](https://orca.dev/plugins) | Answers agent prompts automatically, against human review |

## Making and sharing our own plugins inside

We can write our own plugins inside and share them through the inside Git server. This comes from Orca's [plugin authoring guide](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md) and [catalog reference](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-catalog.md).

1. **Make it.** A plugin is a folder with an `orca-plugin.json` manifest. Claude Code can write it. `orca plugin dev watch .` loads it and reloads on every save.
2. **Use it yourself.** Settings → Plugins → Development folders. It loads as `local.<id>`, labeled "Dev · unverified".
3. **Share it.** Put a catalog repo (a Git repo with `orca-catalog.json`) on the inside Git server. Orca accepts any HTTPS or SSH Git URL, read at `main`, with no password in the URL. Each release is pinned to a commit and a hash of its files. Analysts add the catalog once, then install and update from it.
4. **Or share one plugin** as a plain Git URL. Orca labels it "Unverified".

Limits: names starting with `orca`, and publishers such as `stablyai`, `anthropic` or `github`, are refused outside Orca's official catalog. Checking a catalog uses Orca's validator (`pnpm validate:plugin`), which needs an Orca source checkout with its packages inside.

## Open checks inside

All 31 picks are packed in a Git repo, `orca-plugins-inside`, ready to push inside. Each plugin is unchanged at a pinned commit, with its license; `README.md` and `PLUGINS.md` hold the install steps and full details. They need no build step: Orca runs TypeScript directly.

- [ ] Orca version on the inside PCs (picks need 1.4.220 to 1.4.291)
- [ ] Orca works normally with plugins when it cannot reach its official catalog
- [ ] Plugins that read Claude Code transcripts work with the internal Claude Code service
- [ ] Hebrew text displays correctly in the Markdown and PDF plugins
- [ ] Code review of each `trusted-worker` plugin before analysts get it
- [ ] Licenses: Project Files has none; Needs You Inbox and Observability ship no LICENSE file

## Sources

- [Orca plugin directory](https://orca.dev/plugins)
- [Orca plugin authoring guide](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md)
- [Orca plugin catalog reference](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-catalog.md)
- [Orca official plugin catalog](https://github.com/stablyai/orca-plugins)
- [Plugin platform overview (Greptile, from Orca's source)](https://www.greptile.com/grepository/stablyai/orca/docs/plugin-platform)
- [GitHub topic orca-plugin](https://github.com/topics/orca-plugin)
- Each plugin's repository: linked in the tables above
