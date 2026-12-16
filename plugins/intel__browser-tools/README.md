# Browser Tools MCP (Orca plugin)

Gives agents in Orca T3-style browser tools on Orca's own browser pane. Each agent gets an MCP
server, `orca-browser`, with ten tools. Every tool runs the matching `orca` browser command in the
agent's workspace, so the person watches the agent work in Orca's pane.

Offline, no dependencies, no network calls. Needs Orca 1.4.276 or newer and `node` on the agent's PATH.

## Tools

| Tool | Runs | Notes |
| --- | --- | --- |
| `browser_status` | `orca tab current`, `orca tab list` | Start here |
| `browser_navigate` | `orca goto`, `back`, `forward`, `reload`, `tab create` | `newTab=true` opens a new tab |
| `browser_snapshot` | `orca snapshot` (+ `screenshot --annotate`) | Refs such as `@e3`; text cut at 20,000 characters; `includeImage` adds a labelled screenshot |
| `browser_act` | `click`, `dblclick`, `hover`, `focus`, `clear`, `check`, `uncheck`, `fill`, `select`, `type`, `keypress`, `scroll`, `scrollintoview` | One tool, `action` picks the command; `expectUrl` guards against a moved page |
| `browser_screenshot` | `orca screenshot` / `full-screenshot` | Returned as an image the agent can see |
| `browser_wait_for` | `orca wait` | text, selector, url or load state |
| `browser_evaluate` | `orca eval` | Runs JavaScript in the page |
| `browser_tabs` | `orca tab list / switch / create / close` | |
| `browser_logs` | `orca console`, `orca network` | |
| `browser_dialog` | `orca dialog accept / dismiss` | |

## How it works

1. The plugin's worker runs inside Orca, so it can find Orca's bundled CLI next to Orca's program.
2. Before each agent starts (`agent.launch.before` hook), it copies `server.mjs` and a
   `runtime.json` (where the CLI is) to `~/.intel-browser-tools/`.
3. The manifest's MCP server is `node --input-type=module -e <loader>`. Orca starts one per agent,
   in the agent's workspace. The loader imports `~/.intel-browser-tools/server.mjs`.
4. The server runs `<Orca> <cli> <command> --worktree active --json` with `ELECTRON_RUN_AS_NODE=1`,
   from the agent's folder, and returns the result. Screenshots are read back and returned as images.

Why not an HTTP server: Orca does not tell an HTTP MCP server which workspace is calling, and
`orca` browser commands pick the workspace from the folder they run in. A command server runs in
the agent's folder. Why the copy: a manifest's MCP `command` cannot name a file in the plugin's folder.

## Install

1. Settings → Plugins → Turn on plugins → Development folders → add this folder.
2. Approve it. It asks for no capabilities; it runs its own code ("Full access") and adds one hook,
   one command and one MCP server.
3. Run the command **Browser Tools: install and show setup** once, or just start an agent.
4. Check Settings → MCP servers → From plugins: `orca-browser` should be listed. Turn it on for the agents you want.

From a terminal: `orca plugin dev load <this folder>`, then approve with the printed `--approve <fingerprint>`.

If an agent PC has no `node` on PATH, the setup command prints a manual MCP server entry that runs
the server with Orca's own program (`ELECTRON_RUN_AS_NODE=1`).

## Test without Orca

    node tests/run-tests.mjs

Starts the server exactly as the manifest does and drives it over MCP against `tests/fake-orca.mjs`,
a stand-in that answers like the real CLI. 13 checks.

## Credits

Tool names and descriptions follow T3 Code's preview tools (MIT, T3 Tools Inc.). Finding Orca's
bundled CLI follows the Commit Review plugin by Craig Franklin (MIT).
