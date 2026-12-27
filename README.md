# Orca plugins for inside

30 Orca plugins for the agent-led research setup. None showed outbound network code. Each one is copied
unchanged from its source repository at a pinned commit, with its own license.

- `PLUGINS.md`: full details per plugin (source, commit, version, level, Orca version, license, capabilities, code check).
- `plugins.json`: the same data, machine-readable.
- `plugins/<owner>__<repo>/`: the plugin source. Git metadata, `.github` and `node_modules` were left out.
- `docs/Orca plugins for inside.md` and `.docx`: the explanation doc, exported from the project doc.
- `plugins/intel__browser-tools/`: our own plugin, **Browser Tools MCP**: T3-style browser tools for agents on Orca's browser pane. Why and how: `docs/Browser Tools MCP brief.md`. It is not one of the 30 checked plugins.

Checked on 2026-12-14. The online version of this write-up is the project doc "Orca plugins for inside".

## What a plugin is

An Orca plugin is a folder with an `orca-plugin.json` manifest. The manifest declares one of four levels:

| Level | What it may do |
| --- | --- |
| `data` | Content only: themes, syntax, icons, translations |
| `declarative` | Fixed commands, keybindings, status items |
| `sandboxed-ui` | Panels and editors. Orca blocks their network access |
| `trusted-worker` | Runs its own code with your permissions ("Full access") |

Orca runs TypeScript directly and ignores `node_modules`, so these plugins need no build step and no npm.

## Install inside

1. Clone this repo on the analyst's PC.
2. In Orca: Settings → Plugins → **Turn on plugins**.
3. **Development folders…** → add one plugin folder (the folder that holds `orca-plugin.json`, listed in `PLUGINS.md`).
4. Review what it asks for, then enable it. Nothing runs before that.

From a terminal: `orca plugin dev load <folder>`. A plugin that runs code stops with `approval_required` and
prints the command to re-run with `--approve <fingerprint>`.

Plugins installed this way show as "Dev · unverified". Check the Orca version inside first: these need
Orca 1.4.220 to 1.4.291 (column "Needs Orca").

## The picks

| Use | Plugins |
| --- | --- |
| Human review | Decision Gate, Decision Queue, Agent Inbox, Needs You Inbox, Gate Inbox, Agent Relay, Commit Review, Turn Diff Review |
| Tracing | Claude Trajectory, Observability, Threadbrief, Pitwall, Obsidian Chat Export |
| KB review | Markdown Diff, Obsidian Notes, Git History |
| Sources | PDF Annotator, Office Preview, Office Studio, Word Document Viewer (official), Spreadsheet (official) |
| Diagrams | Draw.io, Mermaid Editor, Excalidraw (official) |
| Safety | Session Check, Purser |
| Usage | Context Meter, Token Monitor, Skill Usage, Session Cockpit |

## How they were checked

1. Listed every repo with the GitHub topic `orca-plugin` (1,145 repos, 1,176 manifests) and Orca's 46 official plugins.
2. Read every manifest: level, capabilities, description.
3. Searched the source of about 80 candidates for network calls and local servers, and read each hit.

"No network code" is a search result, not a security review. Every `trusted-worker` plugin should still get a
code review before it goes to analysts.

## Facts that apply to all

- No Hebrew or right-to-left plugin exists.
- 811 of 1,080 single-plugin repos are `trusted-worker`. Only Orca's official plugins are reviewed.
- Several plugins read Claude Code transcripts from the local machine. Test that they work with the internal Claude Code service.

## License notes

- **Project Files** (31st pick) was removed on 27 Dec because it has no license and this repo is public.
- **Needs You Inbox** and **Observability** say MIT in their manifest but ship no LICENSE file.
- **Draw.io** is Apache-2.0. All others are MIT.
- The `unitea1992__orca-extensions` folder holds the whole repo; only `plugins/gate-inbox` was checked.

## Ruled out

| Plugin | Why |
| --- | --- |
| Agent Scheduler | macOS only |
| Status Updater (Needs Review) | Downloads llama.cpp for Apple Silicon and a Qwen model; no API option |
| local-decider | Downloads a 4.8 GB model by default; supports an OpenAI-compatible server, so it could use an internal API if GLM is reachable as one; auto-allows routine permission prompts |
| ask-form | Calls ask-form.xyz |
| Agent Report Umlando, Looknme Dam | Network calls found |
| Goals for Orca | Calls api.github.com |
| Dorca | Calls openrouter.ai |
| Choice Pilot | Answers agent prompts automatically, against human review |

## Making and sharing our own plugins inside

1. Write a folder with `orca-plugin.json`. Claude Code can write it; `orca plugin dev watch .` reloads on every save.
2. Use it yourself through Development folders (above).
3. To share with the team, put a catalog repo (a Git repo with `orca-catalog.json`) on the inside Git server.
   Orca accepts any HTTPS or SSH Git URL, read at `main`, with no password in the URL. Each release is pinned
   to a commit and a hash of its files. Analysts add the catalog once and install and update from it.
4. Names starting with `orca`, and publishers such as `stablyai`, `anthropic` or `github`, are refused outside
   Orca's official catalog.

Building `orca-catalog.json` for this repo needs Orca's validator (`pnpm validate:plugin`), which needs an
Orca source checkout with its packages. That is not done here.

## Open checks inside

- Orca version on the inside PCs.
- Whether Orca handles plugins normally when it cannot reach its official catalog.
- Transcript-reading plugins with the internal Claude Code service.
- Hebrew text in the Markdown and PDF plugins.
- Code review of each `trusted-worker` before analysts get it.

## Sources

- Orca docs: [plugin-authoring.md](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md), [plugin-catalog.md](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-catalog.md)
- Official catalog: [stablyai/orca-plugins](https://github.com/stablyai/orca-plugins)
- Plugin directory: [orca.dev/plugins](https://orca.dev/plugins)
- Each plugin's repository and commit: `PLUGINS.md`
