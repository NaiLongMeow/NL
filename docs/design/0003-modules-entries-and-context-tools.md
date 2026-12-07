# Modules, microcontrollers, and the context tools

**Status: approved by the user on 2026-12-06.** Sections 1 and 4 record what the user decided; sections 2 and 3 cut the code along those lines, rewritten on 2026-12-06 after the user rejected the first version, which had a microcontroller run no loop and the gateway run its turns, and then approved. The one detail still marked *proposal*, the shared file system's store, is settled in Stage 4. The rules this changes (P2, P6, E1, E5, S2, S5, S7, S8, M6) are amended in [architecture-invariants](../../.agents/memory/architecture-invariants.md).

## 1. What the user decided

- **The gateway's service core makes the model requests.** It speaks every upstream protocol (DeepSeek first, others as they are added), holds the keys, enforces the limits, and keeps each session's last request. Nodes speak one NL protocol to the gateway and know no provider. *Why:* upstream protocols differ, and a device that is hard to update should never need new firmware because a provider changed.
- **Every end runs the agent loop, a microcontroller included** *(user, 2026-12-06)*. The loop is a session's agent loop, the same on every end: it waits for the user's input, notices, and wakes, runs the steps of a turn until `finish`, and waits again. It is not a function that runs one turn.
- **The loop and the distributed part are kept very light** *(user, 2026-12-05)*, since they run on a microcontroller too. The harness, everything else (sessions, compaction, memory, the tool system), is a separate module above them.
- **A microcontroller's harness is in the cloud** *(user, 2026-12-06)*. It has neither the memory nor the storage for sessions or files, so its sessions' JSONL, their compaction, its memory, and the tool catalog are all at the gateway. Because the JSONL is at the gateway, the request is made there: the device's loop sends what is new, and the gateway appends it to the JSONL and sends the model request. The device keeps no transcript, no tool outputs, and no files.
- **Distributed means using what other nodes have** *(user, 2026-12-06)*: calling remote tools, handing work to remote sub-agents, and using remote environments, such as a temporary Linux environment allocated on demand for a development task. Every node uses it; it was always part of the design, not something added for microcontrollers (S8).
- **The shared file system is a module of its own.**
- **Two context tools**, `mark` and `compact`, described in section 4.

## 2. Modules

| Module | Crate | Runs on | What it holds |
|---|---|---|---|
| Contracts | `nl-proto` (exists) | Everywhere | The messages between the ends (P1), including the NL model protocol and the harness protocol of section 3 |
| Link | `nl-link` (new) | Every end, microcontrollers included; `no_std` with `alloc` | The node's side of the gateway connection: credential and refresh (0002), connect and reconnect, heartbeat, streams up and down, enrollment events and notices received. The distributed part goes through it: the node's calls to remote tools, sub-agents, and environments go out, and calls to the node's own tools come in. Bounded buffers and no per-message allocation growth |
| Loop | `nl-core` (new) | Every end: desktop, phone, server nodes, microcontrollers; `no_std` with `alloc` | A session's agent loop (section 1): waits for input, notices, and wakes; runs a turn's steps until `finish`; routes each tool call to the harness, to the node's own handlers, or to a remote node; enforces the message, ask, and finish rules (M5), interrupts (P7), and cues (P8). It reaches the harness through one interface, served by the local harness on a desktop and by the gateway for a microcontroller (section 3). No I/O, no async runtime, no operating system (E1); bounded memory |
| Shared file system | `nl-fs` (new) | Client on every harness node; store in the gateway | Paths and their rules (`/memory/`, the read-only `/compacts/`), versioned writes (a write names the version it read), the node's cache, and the gateway's store. *Proposal:* the store is in PostgreSQL, since memory files and compacts are small text and one database backup then covers them; Stage 4 settles it |
| Harness | `nl-harness` (new) | Desktop, phone, server nodes, and the gateway for microcontrollers' sessions | Sessions: the JSONL tree, checkpoints, rewinding, branches (M2, M3), shared and device sessions, idle archiving, dispatched tasks; the context: snapshot, notices, compaction of every kind (section 4), forks (M4), the output threshold and output files (M7); memory; the tool system (catalog, `tool_search`, `tool_use`, toolsets, MCP) |
| Gateway | `nl-gateway` (exists) | The server | The service core: the model protocol to every upstream, the vault, limits, last requests; accounts and sign-in (0002); the shared file system's store; notices; remote call routing (tools, sub-agents, environments); shared sessions' JSONL; the harness for microcontrollers' sessions (section 3); the host CLI |
| Shells | `apps/desktop`, `nl-node`, `firmware/esp32` | Their platform | Desktop and server node: link, loop, file system client, harness. Firmware: link, loop, audio, cues, its affordances; its harness is at the gateway |

`nl-assets` (pack validation) and `nl-transport` (direct routes, Stage 8) are unchanged. The phone (Stage 7) is a harness node like the desktop.

Dependencies point one way: `nl-harness` uses `nl-core`, `nl-fs`, and `nl-link`; `nl-core` uses only `nl-proto` types, the harness interface among them; `nl-link` uses `nl-proto`. Nothing below the harness knows how sessions are stored, and nothing in the link knows about the loop, so the firmware links the link and the loop and nothing more.

## 3. Requests, and a microcontroller's harness at the gateway

**The NL model protocol.** A node sends the gateway a request in NL's own form: the messages, the tool definitions, and the binding it wants (a name the operator configured, never a URL or a provider's model id). The gateway's adapter for that binding turns it into the upstream request and turns the upstream stream back into NL events: thinking deltas, working text deltas, tool call starts and argument deltas, usage, and the stop reason. Two rules keep the prefix cache working (M2): the translation is deterministic, so the same NL request always produces the same upstream bytes, and an adapter appends, never reorders. The gateway records each session's last request from this form (S5). The provider-cache spike measures it through the gateway.

**The harness protocol.** The loop reaches the harness through one interface (section 2). On a desktop or a server node the harness is in the same process; for a microcontroller it is the gateway's, which embeds `nl-harness`, and the interface is carried over `nl-link`:

- Each step, the device's loop sends what is new: the user's input, and the results of the tool calls it ran. The gateway appends it to the session's JSONL, builds the request from the JSONL (M2), sends it, and streams the model's events back to the device. *(user, 2026-12-06: the JSONL is at the gateway, so the request is made there.)*
- The loop handles `message`, `ask`, and `finish` itself (M5). It sends the other core tools (files, `shell`, web, `mark`, `compact`, `tool_search`, `tool_search_agent`, `tool_use`, `skill`, `subagent`, `remote_agent`, `stop`) to the harness at the gateway, runs its own affordances on the device within their safe ranges (T7), and calls other nodes' tools remotely (S8).
- A microcontroller's session is then a session like any other whose record the gateway keeps, as it keeps a shared session's (S2), and the device is complete with only a gateway account (S7). The gateway's share of the small-server budget is measured with microcontrollers' sessions open.

**What else the device does.** Wake word, capture and playback, speech streamed up and synthesized speech or text streamed down, cues rendered on what it has, its affordances executed within its own safe ranges (T7), signed updates (T8, P5). Recognition and synthesis go through the gateway like model requests.

## 4. The context tools

The user's design of 2026-12-05. Both tools are core tools (M6), so every session of the main agent has them on every node and provider. *(user, 2026-12-07)* A third tool, `context_info`, now `context__info`, shows how the context stands; it was a core tool until the core tools were summed up again the same day, and is now in the Context toolset ([0005](0005-tools-ledger-context-surgery-presets.md), section 5.4).

### 4.1 `mark`

The context mark tool *(user, 2026-12-05)*.

The model calls it when it has finished a part of the work. The harness summarizes the stretch from the previous mark (or the start of the session) to this call, and appends the summary to the context as the tool's result.

- The summary is made by a fork that sends the whole current prompt from the start plus one instruction naming the stretch (M4), so it hits the provider's prefix cache.
- Nothing is removed: the stretch stays in the context with its summary after it, and the prefix stays unchanged. The stretch is dropped later, when the context is next rebuilt (4.4), and its summary then stands in for it.
- Arguments, both optional and not allowed together:
  - `instruction`: how to summarize, passed to the fork.
  - `summary`: the summary itself. The harness uses the model's text as it is and runs no fork.
- The loop goes on after the call, as after any tool.

### 4.2 `compact`

The model calls it when it judges that the context above is no longer needed. The harness summarizes the whole context and starts a new prefix from the summary (S5).

- The summary is made the same way, by a fork over the whole current prompt, unless the model supplies it.
- Arguments, all optional; `instruction` and `summary` are not allowed together:
  - `instruction`: how to summarize.
  - `summary`: the summary itself, used as it is, with no fork.
  - `continue`: whether the loop goes on after compacting. Default `true`: the next request is sent on the new prefix, as when part of a task is done and the rest follows. With `false`, as when compacting at the end of a task, the turn stops after compacting, and because a turn ends only through `finish` (M5), the same response must call `finish` after `compact`. A `compact` with `continue: false` and no `finish`, or with `continue: true` and a `finish`, is refused with an error the model sees.

### 4.3 Four kinds of summary, four framings

Each way of summarizing tells the model something different about what came before, so the summary enters the new context under its own framing, and the fork that writes it gets its own instruction:

| Kind | Made when | What the framing tells the model |
|---|---|---|
| Mark | The model called `mark` | A part of the work was finished and marked by the model; this is what it achieved |
| Compact | The model called `compact`, or the user compacted the session with Summarize now *(user, 2026-12-06)* | The model judged the earlier context no longer needed |
| Autocompact | The context reached the compaction threshold | The context was only full; the work may be in the middle, so what was in progress is kept exactly |
| Archive | The session was idle for its archiving time after its last turn and was archived (4.11 of the UI note); also *(user, 2026-12-06)* when the user ended it or the gateway compacted for a node that went away, with the reason named | The conversation ended some time ago; this is the record to carry on from |

The framings and instructions are English text in the harness (M1), each with a replay test (E3).

### 4.4 When marked stretches are dropped

*Settled with the user, 2026-12-05 and 2026-12-06.* The user asked for marked stretches to leave the context while their summaries stay, for only the latest few summaries to stay in full so that a long session does not fill up with them, and for as little cache breakage as possible.

**What a rebuild costs.** The provider caches prompts by prefix, so a change at one position makes everything after it a cache miss. Dropping a stretch therefore costs one uncached read of everything after the first change, and nothing before it. Three rules follow:

1. **Never drop at the `mark` call.** The call appends its summary and changes nothing; the fork that writes the summary hits the cache.
2. **Drop in batches.** One rebuild removes every marked stretch at once and pays for one miss, instead of a miss per stretch.
3. **Change as late in the prompt as possible.** The parts that change least come first, so a rebuild leaves the start of the prompt cached.

**When the harness rebuilds.** Only between steps, before the next request, and only when there is a marked stretch to drop:

- **The context reaches the compaction threshold (4.7), that is, it is full.** The harness rebuilds first, which needs no model call. Only if the context is still above the threshold does it autocompact.
- **The cache is already cold.** When the time since the session's last request exceeds the cache lifetime (4.7), the next request misses entirely anyway, so a rebuild then costs nothing extra and makes every later request smaller. This is what lets a session with a short unmarked tail outlive its cache instead of being archived (4.6).
- **`compact` and archiving** start a new prefix anyway (4.2, 4.3); the rebuilt layout below carries over into it.

**The layout after a rebuild**, in order, from least to most often changed:

| Part | Content | Changes when |
|---|---|---|
| Fixed start | System prompt, tools, memory snapshot (M2) | Never within the session; also shared with other sessions |
| Index of older marks | One line per mark: its title and the path of its summary in `/compacts/` | Older summaries are moved into it |
| Recent summaries | The latest marks' summaries in full | A rebuild adds the new ones |
| The rest | Everything after the last marked stretch, as it was | Every step appends to it |

- **Every summary goes to the gateway's archive.** *(user, 2026-12-05)* Every summary of every kind (mark, compact, autocompact, archive) is stored in the account's read-only `/compacts/` folder at the gateway (S3, S5), which already collects them so that all of them can be traced in one place; its first line is its title, and it names its session and the stretch it covers. An older mark leaves the context as one index line pointing there, and the model reads the whole summary with `read` or finds it with `grep` when it needs it. Nothing is lost, and the context stays bounded.
- **Recent summaries are kept in batches.** To begin with, at least 4 and at most 8 stay in full. A rebuild that would leave more than 8 moves the oldest 4 into the index together. The other rebuilds leave the summaries block as it was and change the prompt only after it, so the miss covers only the rest. The number is also bounded by size: when the summaries would take more than a tenth of the context length (4.7), the oldest move to the index early.
- **The index is bounded too.** Past a tenth of the context length, its oldest lines collapse into one line naming how many earlier marks there are and where in `/compacts/` they are.
- **Determinism.** A rebuild appends a line to the JSONL naming the stretches it dropped and the summaries it moved, and the prompt is built from that line alone, so every device that runs a shared session's turn sends the same bytes. Rewinding to a checkpoint before the rebuild still restores the prompt sent there (M2), and every line stays in the JSONL (S2).
- **Background tasks still running.** *(user, 2026-12-07)* A rebuild may drop the step that started a background task, so after every rebuild, and after every summary that starts a new prefix (4.2, 4.3), the harness appends a notice naming the session's background tasks still running, each with its id and description, so that the character can still stop them; should one be left out, `background_tasks_list` lists them ([0005](0005-tools-ledger-context-surgery-presets.md), 3.10).

The numbers are starting points; Stage 3 measures them against the real provider and replaces them (E7).

### 4.5 Where they show

- Full view: a mark is a thin divider at the end of its stretch, "Marked · View summary"; a compact is the existing divider, with its kind ("Summarized by Dafeiyu", "Summarized: context full"). Chat view hides both, as it hides compacts now.
- The summary is recorded in the JSONL as a history line (M3), so replays and rewinds see it.

### 4.6 When Auto archives

*(user, 2026-12-05)* Auto archiving ([UI note](ui.md), 4.11) used to archive every idle session 5 minutes before its prompt cache expired. Archiving exists because carrying on a long conversation without the cache is expensive; a conversation that is not long costs little to read again uncached. So Auto now archives before the cache expires only when the **unmarked tail** is long: the context from the session's last mark (or its last compact, or its start, whichever is latest) to its last message.

- Idle means no running turn, task, or question, so the tail does not grow while the session waits, and the harness decides when the session goes idle.
- **Tail above the archiving threshold:** archive before the cache expires (5 minutes before the cache lifetime, 4.7), while the summarizing fork still hits the cache.
- **Tail at or below it:** let the cache expire. If the user comes back, the next request pays for one uncached read of the fixed start, the summaries, and the tail, and the cold-cache rebuild (4.4) drops the marked stretches at the same time. If nobody comes back, the session archives after 3 days, as a plain tidy-up; the archive summary is then made without the cache, which is cheap because the tail is short and the marked stretches are already summarized.
- The rule counts the tail only. The marked stretches before it already have summaries and leave the context at the next rebuild, and the summaries and the index are bounded (4.4).
- A number of minutes the user chose in Settings is kept as it is; only Auto follows this rule.
- **The archiving threshold** *(user, 2026-12-06)* is a setting in Settings > Sessions: 128K by default, with a floor, and the context length (4.7) as its ceiling. The floor is 32K *(user, 2026-12-06)*, below which nearly every idle session would be archived early.
- **Claude Code's idle compaction, for comparison** (its settings reference, `idleCompaction`, read 2026-12-05): it compacts a conversation idle for about an hour since its last request, just before Anthropic's one-hour prompt cache expires, only on that one-hour cache (never on the five-minute one), and only when the whole context has reached `CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS`, 200,000 tokens by default and never below 100,000. It counts the whole context because it has no marks; NL counts the unmarked tail, since marked stretches are already summarized, and sets the threshold by the context length rather than a fixed minimum.

### 4.7 Context length and the cache

*(user, 2026-12-06)* Nearly every model now has a context window of about 1M tokens, and some users lower the context length, to 512K for instance, to save money. NL keeps its token use low by hitting the cache, not by cutting the context short.

**What DeepSeek charges and caches** ([pricing](https://api-docs.deepseek.com/quick_start/pricing) and [context caching](https://api-docs.deepseek.com/guides/kv_cache), read 2026-12-06): both `deepseek-flash` and `deepseek-v4-pro` have a 1M window. Per million input tokens, a cache miss costs 50 times a hit on Flash ($0.30 against $0.006 at peak) and 30 times on Pro ($1.32 against $0.044). The cache matches whole prefix units only, is best effort, and is cleared "typically within a few hours to a few days" after it stops being used; no fixed lifetime is stated. Each response reports `prompt_cache_hit_tokens` and `prompt_cache_miss_tokens`.

**The sizes.**

| Size | Who sets it | What it does |
|---|---|---|
| Window | The model | The most the model accepts |
| Context length | The user, in Settings > Sessions; by default the model's window, with 128K, 256K, 512K, and 1M offered up to it | How large a session's context may grow |
| Compaction threshold (S5, M7) | Follows the context length: a margin below it, enough for the summarizing fork's output and one more step (Stage 3 fixes the margin) | The context is full: the harness first drops the marked stretches (4.4), and autocompacts only if that is not enough. The output threshold lies below it |
| Archiving threshold (4.6) | The user, in Settings > Sessions; 128K by default, at most the context length and at least a floor | How long the unmarked tail of an idle session must be for Auto to archive it before its cache expires |
| Cache lifetime (4.6) | The user, in Settings > Sessions; 3 days by default *(user, 2026-12-06)* | When Auto counts a session's cache as expired, and when a rebuild costs nothing extra (4.4) |

**When the cache will expire.** *(user, 2026-12-06)* DeepSeek states no lifetime, so the time Auto counts on (4.6) is the cache lifetime in the table above, a setting the user sets, 3 days by default. NL does not estimate it.

**Other rules that keep the cache hit:**

- A session keeps one upstream key for its life (the gateway pins it), since a cache may not be shared across keys; the provider-cache spike checks.
- The fixed start is byte-identical across all sessions of all accounts (system prompt and core tools); the memory snapshot comes after it, so the sessions of one account share the snapshot too until memory changes.
- The gateway records hits and misses per request, the usage screen shows the cache hit rate, and a falling rate is a regression (E7).

## 5. The tools, all together

Every session of the main agent has the same core tools on every node and provider (M6). *(user, 2026-12-07)* These 20 are the core tools, `skill` added by the user the same day, and the number stays: none is added without the user. Working names; the Stage 3 design note fixes names and schemas. *(user, 2026-12-07)* Every tool now has a switch, set by the session's preset and flipped by the character, a switch being a setting, so the core tools a session has depend on its preset ([0005](0005-tools-ledger-context-surgery-presets.md), proposed).

| Tool | What it does | Decided |
|---|---|---|
| `message` | The only way to speak to the user; streams into a bubble (M5) | User, 2026-11-18 |
| `ask` | Asks the user a question and waits, in one of several forms: options with Something else, a text box, a choice of two, a confirmation the character chooses to ask, and more; the user may always answer in their own words or skip (UI 4.13) | User, 2026-11-19 and 2026-12-06 |
| `finish` | The only way to end a turn; a silent turn must say so in an argument (M5) | User, 2026-11-18 |
| `read`, `write`, `edit` | Read, create, and edit files: this node's, the shared file system's under `/memory/`, and the read-only `/compacts/`, and the session's output files | User, 2026-11-18 |
| `glob`, `grep` | Find files by path pattern; search file contents | User, 2026-11-18 |
| `shell` | Runs a command in a shell the device offers, the built-in shell among them, in which the other tools are commands ([0005](0005-tools-ledger-context-surgery-presets.md), 3.5 to 3.7) | User, 2026-12-07 |
| `web_search`, `web_fetch` | Search and fetch the web through the gateway (E5) | User, 2026-11-18 |
| `tool_search` | Finds tools in the catalog: keywords, `select:<id>` for one definition, or `import:<toolset>` for every definition of a toolset ([0005](0005-tools-ledger-context-surgery-presets.md), 3.2) | User, 2026-11-18 |
| `tool_use` | Calls a tool from the catalog whose definition the session has seen | User, 2026-11-18 |
| `skill` | Runs a skill by its name, as Claude Code's `Skill` does; a skill is as the [Agent Skills specification](https://agentskills.io/specification) defines it ([0005](0005-tools-ledger-context-surgery-presets.md), 3.12) | User, 2026-12-07 |
| `mark` | Marks a finished part of the work and summarizes it (4.1) | User, 2026-12-05 |
| `compact` | Summarizes the whole context and starts a new prefix (4.2) | User, 2026-12-05 |
| `tool_search_agent` | A sub-agent on a fast model that finds tools for a need said in words ([0005](0005-tools-ledger-context-surgery-presets.md), 3.8) | User, 2026-12-07 |
| `subagent` | Starts a sub-agent that works for the caller in a session of its own; each other node that supports sub-agents has a sub-agent tool of its own ([0005](0005-tools-ledger-context-surgery-presets.md), 3.10) | User, 2026-12-07 |
| `remote_agent` | Gives a task to a session on a node it names, an existing one or a new one, which may start from a fork of the caller's context; the task carries on when the caller's session closes ([0005](0005-tools-ledger-context-surgery-presets.md), 3.10) | User, 2026-12-07 |
| `stop` | Stops any background task by its id: a command in the background, a sub-agent, or a session monitor ([0005](0005-tools-ledger-context-surgery-presets.md), 3.10) | User, 2026-12-07 |

Open: whether dispatching tasks to other sessions (UI 4.12) is a core tool or a toolset (UI open question 11).

Behind `tool_search` and `tool_use`, in the catalog: the node's built-in toolsets (for example device, audio, and Context); other nodes' toolsets while they are online, a microcontroller's affordances among them; installed NL toolsets; MCP servers. The tool search agent (the tool finder until 2026-12-07), a built-in agent, has catalog tools of its own (list categories, toolsets, and tools; search; read definitions) and returns recommendations through `finish`. *(user, 2026-12-07)* The character calls it directly with `tool_search_agent`, saying in words what kind of tool it wants or what problem it must solve ([0005](0005-tools-ledger-context-surgery-presets.md), section 3.8). Forks and tasks, which cannot call `message`, return their result through `finish` (*proposal*, [tool-system](../../.agents/memory/tool-system.md)). Memory needs no tools of its own: memory is files.

## 6. What changes in the plan

- Stage 2: the model proxy is the gateway's service core with its adapters (DeepSeek and a fake), speaking the NL model protocol to nodes.
- Stage 3: `nl-proto` gains the model protocol and the harness protocol; `nl-link`, `nl-core`, and `nl-harness` are built, with `mark` and `compact` among the core tools; the command-line and desktop shells use them.
- Stage 4: `nl-fs` and the gateway's store.
- Stage 5: remote environments, beside remote tools and tasks (S8); the agent placed them in Stage 5.
- V2: the device runs `nl-core` on `nl-link`, and its harness is at the gateway.

## 7. Decisions

Approved by the user on 2026-12-06: the module cut (section 2); the harness protocol (section 3); when marked stretches are dropped and how many summaries stay in full (4.4); the archiving threshold's floor of 32K (4.6); a compaction the user asks for uses the compact framing, and a session the user ends or the gateway compacts for a node that went away uses the archive framing (4.3); the cache lifetime is the user's setting, 3 days by default (4.7). Amended by the user on 2026-12-07: after a rebuild, or a summary that starts a new prefix, a notice names the background tasks still running (4.4).
