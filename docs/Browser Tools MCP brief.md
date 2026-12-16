# Browser Tools MCP: T3-style browser use in Orca

Checked on 2026-12-16 against the source of T3 Code and Orca (`main` branches). The plugin is in
`plugins/intel__browser-tools/`; this brief explains why it is built this way and what to check inside.

## Goal

Agents in Orca should drive Orca's built-in browser the way T3 agents drive T3's preview: with
real MCP tools that return the page, its elements and screenshots, while the person watches the pane.

## What T3 does

T3's server runs an HTTP MCP server and gives agents a preview toolkit
(`apps/server/src/mcp/toolkits/preview/tools.ts`):

| T3 tool | What it does |
| --- | --- |
| `preview_status` | Tab state: owner, dialog, URL, title, loading, viewport, tabs, profiles |
| `preview_open`, `preview_navigate` | Open a tab or go to a URL or dev-server port |
| `preview_snapshot` | Page state, accessibility tree with `aria-ref` refs, diagnostics; text capped near 20 KB; image only when asked |
| `preview_act` | One tool for click, type, hover, select, drag, upload, press, scroll |
| `preview_wait_for`, `preview_evaluate` | Wait for conditions; run JavaScript |
| `preview_dialog`, `preview_resize`, `preview_set_appearance` | Dialogs, viewport, dark/light |
| `preview_recording_start/stop` | Record the tab |

Design points worth copying: one snapshot tool and one act tool, refs from the snapshot, text caps,
screenshots only on request, and clear rules in each tool description.

## What Orca has

- A real Chromium browser per workspace. The agent's cursor and activity badge show on the page when it acts.
- The `orca` CLI drives it: `snapshot` (refs such as `@e3`, `--interactive`, `--delta`, `--selector`),
  `click`, `fill`, `type`, `keypress`, `wait`, `eval`, `screenshot --annotate`, `tab …`, `console`,
  `network`, `dialog …` and about 60 more.
- Agents learn the CLI from the `orca-cli` skill and run it as shell commands. That is the gap:
  screenshots are saved as files the agent must open, every step is a shell call, and the agent must
  remember the flags.
- Plugins have no browser permission, but a plugin can add MCP servers that Orca offers to every
  agent it launches (`contributes.mcpServers`, Orca 1.4.276+).

## Design

1. **A command server, not an HTTP server.** Orca does not tell an HTTP MCP server which workspace
   is calling (`mcp-http-bridge-protocol.ts` sends only the server's own headers). Orca starts a
   plugin's command server once per agent, in the agent's folder (`mcp-connect-bridge.ts`), and
   `orca` browser commands pick the workspace from that folder.
2. **Copy the server to a fixed place.** A manifest's MCP `command` and `args` are used as written;
   there is no way to name a file in the plugin's folder. The plugin's worker copies `server.mjs`
   to `~/.intel-browser-tools/` and the manifest runs a 398-character loader with `node -e`.
3. **Install before every agent.** The worker registers an `agent.launch.before` hook (no
   capability needed), so Orca starts it and it refreshes the copy before each agent launches.
4. **Use Orca's bundled CLI.** The worker runs inside Orca, so it finds
   `resources/app.asar.unpacked/out/cli/index.js` next to Orca's program and records it in
   `runtime.json`. The server runs it with `ELECTRON_RUN_AS_NODE=1`, as the Commit Review plugin does.
   It falls back to `orca` on PATH.
5. **No dependencies.** MCP over stdio is newline-delimited JSON-RPC; the server implements
   `initialize`, `tools/list`, `tools/call` and `ping` by hand, because Orca ignores `node_modules`.

## Tools in the plugin

| Tool | Orca command |
| --- | --- |
| `browser_status` | `tab current`, `tab list` |
| `browser_navigate` | `goto`, `back`, `forward`, `reload`, `tab create` |
| `browser_snapshot` | `snapshot` (+ `screenshot --annotate` when `includeImage`) |
| `browser_act` | `click`, `dblclick`, `hover`, `focus`, `clear`, `check`, `uncheck`, `fill`, `select`, `type`, `keypress`, `scroll`, `scrollintoview` |
| `browser_screenshot` | `screenshot`, `full-screenshot` (returned as an image) |
| `browser_wait_for` | `wait` |
| `browser_evaluate` | `eval` |
| `browser_tabs` | `tab list / switch / create / close` |
| `browser_logs` | `console`, `network` |
| `browser_dialog` | `dialog accept / dismiss` |

Every call adds `--worktree active --json`. CLI errors come back as tool errors with Orca's own
"next steps". Text results are cut at 20,000 characters.

## Tested here

- 13 end-to-end checks (`node tests/run-tests.mjs`): the server started exactly as the manifest
  says, driven over MCP against a stand-in CLI that answers like the real one.
- Connected with the official MCP SDK client: 10 tools listed, screenshot returned as an image.
- Manifest validated against Orca's `orca-plugin.v2.schema.json`.
- Worker run against a mock Orca: installs the files, the hook passes launches through unchanged.

Not tested here: anything against a real Orca. There is no Orca in this workspace.

## Test inside

1. Load the folder: Settings → Plugins → Development folders, or `orca plugin dev load <folder>`.
2. Start any agent once (or run **Browser Tools: install and show setup**). Check that
   `~/.intel-browser-tools/server.mjs` and `runtime.json` exist and that `cliEntry` is not null.
3. Settings → MCP servers → From plugins: turn `orca-browser` on for the test agent.
4. Ask the agent: "Open http://localhost:<port> in the browser, take a snapshot, click Sign in,
   and show me a screenshot." Watch the pane.
5. Compare with the same task in T3: speed, number of steps, whether the agent sees the screenshot.

## What to check inside

| Check | Why | If it fails |
| --- | --- | --- |
| `node` is on the agent's PATH | The manifest command is `node` | Use the manual server entry the setup command prints (Orca's program with `ELECTRON_RUN_AS_NODE=1`) |
| The tools act on the agent's own workspace tab | Relies on Orca starting the server in the agent's folder | Pass `--page` from `tab list`, or add a `workspace` argument |
| `wait --load` accepts load, domcontentloaded, networkidle | Values not confirmed in Orca's docs | Drop the `load` option |
| A `fill` value that starts with `--` | The CLI may read it as a flag | Send such values with `type` |
| GLM 5.3 Flash calls the tools well | Small models struggle with long tool lists | Trim to five tools: status, navigate, snapshot, act, screenshot |
| Agents still reach for the `orca` CLI skill | Both are offered | Add one line to CLAUDE.md: "For the browser, use the orca-browser tools." |

## Not included yet

T3's tab ownership and hand-off between agent and person, recording, viewport and dark-mode
settings, file upload, and drag. Orca's CLI has `viewport`, `set media`, `upload` and `drag`, so
these can be added as more `browser_act` actions or tools.

## Sources

- T3 Code preview tools: `apps/server/src/mcp/toolkits/preview/tools.ts` and `handlers.ts` in [pingdotgg/t3code](https://github.com/pingdotgg/t3code) (MIT)
- [T3 MCP and preview automation (DeepWiki)](https://deepwiki.com/pingdotgg/t3code/5.9-mcp-and-preview-automation)
- Orca browser: `docs/site/content/docs/browser/overview.mdx` and `cli/reference.mdx` in [stablyai/orca](https://github.com/stablyai/orca)
- Orca CLI browser commands: `src/shared/browser/automation/orca-browser-cli-commands.ts`, `src/cli/browser/`
- Orca plugin MCP servers: `docs/reference/plugin-authoring.md` (MCP servers, workers, hooks), `docs/reference/plugin-manifest.md`, `src/shared/plugins/contributions/plugin-mcp-server-contribution.ts`
- How Orca starts MCP servers for agents: `src/main/mcp-servers/agent-files/mcp-connect-bridge.ts`, `mcp-http-bridge-protocol.ts`, `src/cli/mcp/mcp-caller-workspace.ts`
- Finding Orca's bundled CLI: `cli.mjs` in [Craig-Franklin/orca-commit-review](https://github.com/Craig-Franklin/orca-commit-review) (MIT)
- MCP-over-stdio pattern without npm: [dale0525/orca-plugins](https://github.com/dale0525/orca-plugins) `plugins/ux-audit`
