---
name: tool-system
description: Recall before designing or implementing the harness's tools, tool search, toolsets, tool switches, MCP support, remote tool calls, the message, ask, and finish tools, built-in agents, risk hints and evidence, the `shell` tool and the built-in shell, or how tool calls are named and shown in the UI.
metadata:
  type: project
  scope: The harness core's tool surface on every node and provider, NL toolsets, MCP servers, and how tool calls appear in every UI
  status: active
  last_verified: 2026-12-07
---

The harness offers the model one small, fixed set of tools and reaches every other tool through two of them: `tool_search` finds tools and `use_tool` calls them, on every provider. The rules are M5 and M6 in [[architecture-invariants]]; this entry explains the parts and the reasons, and marks what is still the agent's proposal.

## What the model sees

| Part | Where it sits | Size |
|---|---|---|
| The core tools | Tool definitions, identical on every node and provider for the sessions of one preset (user, 2026-12-07) | Fixed within a session |
| The tool categories | System prompt, fixed text written by NL | Fixed |
| The account's devices, and a few of its most-used tools with their signatures | Session-start snapshot, refreshed at compaction | Bounded |
| Search results and loaded definitions | Appended as tool results | Bounded by the output threshold (M7) |
| Changes to tools the model has seen in the session (their device went offline or came back, a definition changed) | Appended notices | Bounded by what was seen |

Nothing the model sees grows with the number of toolsets or devices that exist.

The core tools (working names; the Stage 3 design note fixes names and schemas):

- `message`: the only way to talk to the user; it streams into a bubble (M5).
- `ask`: asks the user a question and waits for the answer; it renders as a question card, and the user may answer in their own words or skip *(user, 2026-11-19: "向用户提问的功能，这个实则在harness里很常见")*. *(user, 2026-12-06)* A question comes in several forms, among them options (one or several) with Something else, a single text box, and a choice of two. One of them is a confirmation, which takes the place the approval had: the character asks whether it may go ahead with one action, and the question shows with the card the approval used to have. Whether to ask is the character's own decision, guided by the user's habits; nothing requires it (product rule 11). The full set of forms and how each shows are in [docs/design/ui.md](../../docs/design/ui.md), section 4.13.
- `finish`: the only way to end a turn (M5). When the turn sent no message, or its last tool call before finish was not a message, finish must carry an explicit silence argument whose value names that case; otherwise the harness refuses it with an error the model sees.
- `read`, `write`, `edit`, `glob`, `grep`: the base file tools *(user, 2026-11-18)*. `glob` finds files by path pattern, newest first, and also lists folders; `grep` searches file contents by regular expression and returns matching lines, matching files, or counts. The names and their meaning follow Claude Code and OpenCode, which DeepSeek documents integrations with, so the model already knows them. They act on this node only: paths under `/memory/` are the shared file system, `/compacts/` is its read-only folder, the session's output folder holds its tool outputs, and other paths are files of this node. Memory needs no tools of its own, because memory is files (S3).
- `web_search`, `web_fetch`: through the gateway's proxy (E5). DeepSeek offers these as server tools ([[deepseek-reference-provider]]); the adapter decides how to map them.
- `tool_search` and `use_tool`.
- `switch_tool`: turns a core tool, a toolset, or one tool on or off for this session *(user, 2026-12-07: the character can operate the switches; the tool and its name are the agent's proposal)*.
- `mark` and `compact`: the context tools *(user, 2026-12-05)*. `mark` summarizes the stretch since the previous mark and appends the summary without removing anything; `compact` summarizes the whole context and starts a new prefix, and can stop the loop (then with `finish` in the same response). Both take either an `instruction` for the summarizing fork or the `summary` itself. Details and the four framings of summaries are in [docs/design/0003](../../docs/design/0003-modules-entries-and-context-tools.md), section 4.

## Toolsets

- Every tool beyond the core belongs to a toolset: a named group of related tools, usually about ten or fewer (a guideline, not a hard limit), described in NL's toolset format. The format holds the toolset's id, display name, category, and one-line description (what search matches), and for each tool: id, display name, description, input schema, the risk hints the permission policy uses (deletes data, contacts people, spends money, acts on the physical world; T7), which make a call need evidence from the ledger (below), the key argument shown in the UI, a short localized activity text for the chat view's working indicator, and an optional dedicated rendering.
- Toolsets come from a node's built-in sets (for example shell, device, audio), from other nodes that offer theirs through the gateway's capability registry (S8), and from installed third-party toolsets. Third-party code always runs outside the node process (T8).
- MCP servers work directly, without conversion. Each counts as one toolset with defaults: category "other", the server's own tool names, descriptions treated as untrusted (T6) and shortened for search, and, as the agent proposes, risk hints from one automatic pass over the descriptions when the server is added. (Until 2026-12-07 this said "unknown risk, so every call asks first", which product rule 11 had ruled out.) NL ships a skill, an instruction folder that coding agents can follow, that turns an MCP server into an NL toolset: it writes the manifest, chooses the category, display names, and risk hints, and splits a large server into several toolsets.
- *(user, 2026-11-18)* No tool takes a node argument. What another node offers appears in the catalog as that node's own toolsets, holding exactly the tools that node's policy allows for this account (T7). *(user, 2026-11-18)* Each allowed remote tool is registered in the catalog while its node is online: it is removed when the node goes offline and added again when the node comes back. A node that lets others read its files but not edit them offers a read tool and no edit tool, so the model cannot misread its permissions. When several nodes offer the same toolset, each appears as its own entry, and the model picks one by name (P3: the choice is by capability, never by device type).

## Finding and calling

- `tool_search(query)` returns one line per matching entry, best matches first; an exact id returns the full definition, which is what a "help" tool would do. Query forms, borrowed from Claude Code's ToolSearch: keywords, and `select:<id>` to load one definition. Its description tells the main agent to hand broad exploration to the tool finder, so that the main context does not fill early.
- No tool has a fixed number of results or a page size *(user, 2026-11-18)*. The only limit on any tool's output, in any agent, is the output threshold (M7): the output is cut where it would take the context past that threshold, which lies below the compaction threshold, and the context gets the path of the file that holds the whole output (see "Tool output files").
- The catalog is live: tools appear when their node comes online or their toolset is installed, and disappear when the node goes offline or the toolset is removed. Replays stay exact because search results are recorded as tool results (E3). A call that races a node going offline fails with a clear error.
- `use_tool(tool, args)` runs only tools whose definitions the model has seen in this session. Calling an unseen tool returns its definition, and the model calls again. Arguments are checked against the definition, and an error returns the correct definition. If the definition changed since the model saw it, the call fails and returns the new one.
- The tools found in a session are recorded at compaction, and the new prefix carries their signatures, within a bound, so the model need not search again. Claude Code keeps its discovered tools across compaction the same way.
- A built-in agent (called a preset agent until 2026-12-07), the tool finder, takes a vague need and explores the catalog in its own context with catalog tools of its own *(user, 2026-11-18)*: listing categories, toolsets, and tools, searching, and reading definitions. Its context starts small and is thrown away once it answers, so it can read whole categories. It returns recommended tool ids with reasons. The main agent then loads and calls them, so every call passes the main agent's policy check (T7). It is the first of the harness's built-in agent types; the reviewer of high-risk calls is another (below).

## Switches and evidence

*(user, 2026-12-07)* Tools are attachable from outside and configurable, every tool can be switched on and off, and the character can operate the switches. Sessions start from presets, which set the system prompt and the switches (bash off, the browser toolset off and the remote browser toolset on), and some high-risk operations need the user's own words from the ledger as evidence, checked by an automatic review (T7, T11). The agent's design, awaiting approval, is in [docs/design/0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), sections 3 and 4:

- Three layers: what the user installed (with each toolset's options, from its manifest), what the session's preset switched on, and what the character switched with `switch_tool`, for that session only. `message` and `finish` are always on.
- A flipped switch changes no definition already sent (M2, M6): toolsets are behind `tool_search` and `use_tool` anyway, a core tool switched off fails when called, one switched on mid-session is called through `use_tool`, and the next compaction builds the definitions from the switches.
- *(user, 2026-12-07)* A preset or the user can lock a switch, and the character cannot change a locked one.
- *(user, 2026-12-07)* Minimal means fewer tools, not fewer abilities: research finds that a minimal agent with only bash does better with today's models (mini-swe-agent and FreeHand are examples; FreeHand's paper finds the reverse with lower-tier models, DeepSeek V4.1 Flash among them; 0005, section 3.5). The tool that runs commands is `shell`, whose argument picks one of the shells the device offers: NL detects Git Bash, the system bash, zsh, and the like, and PowerShell 7 as `pwsh`, off by default; brush is built in as the fallback where there is no bash; and the user can add any program as a shell, Python included, with its location and a description for the character, announced by a notice when added during a session so that the cache still hits. Only the built-in shell maps the harness's tools to commands, each named `n_` and the tool's internal name (`n_read`, `n_tool_search`), so that no command hides a program or builtin the model knows, usable from the `sh` scripts it runs; Minimal works through it. Coding agent keeps its tools as definitions, on the model of Claude Code's. A key injected through environment variables, new for every shell call, ties commands to their session exactly; commands work across nodes and on phones, with advanced backoff. `shell` takes many parameters, as Claude Code's Bash does, but none to leave the sandbox, which is an outside setting; the sandboxed version's usage says so in one more sentence, a switch while a session runs is announced by a notice, and a privilege-escalation toolset will later be the character's way out; the built-in shell needs no `use_tool`; each shell has a name, unique without regard to case, and a display that may repeat (Git Bash and the built-in shell both show as `Bash`; without one, the name shows as it is). The character can make these settings for the user. The agent's proposal (0005, sections 3.5 to 3.7): Minimal's definitions are `message`, `finish`, and `shell`; `shell` becomes a core tool in place of the shell toolset's; a name `n` on every shell's path was tried and dropped as too heavy.
- *(user, 2026-12-07)* The shell comes sandboxed and unsandboxed, as a setting; a cloud node has the sandboxed one by default, and a node can be set to allow only it, to protect the server, in which case it offers no other.
- Proposals: a call of a tool with a risk hint carries evidence in `use_tool`'s envelope, and the user can turn that off per tool, never per call; the sandboxed shell needs no evidence and the unsandboxed one counts as high-risk; built-in toolsets Context (context surgery and the cache check) and Ledger (search and read the user's words).


*(user, 2026-11-18)* Every tool output is saved as a file of the session that made the call, in the session's folder next to its JSONL. An output that fits under the output threshold (M7) also goes into the context whole. One that does not fit puts into the context the part that fits, the file's path, and its size, and the model reads or searches the rest with `read` and `grep`, which reach the session's output folder by path. Claude Code persists oversized tool results the same way; NL saves every output, and the cut point is the output threshold rather than a fixed size.

Three problems reported against Claude Code's version shape the rules:

- The JSONL holds what the model saw and the file's path, never the full output again, so a session with large outputs stays quick to resume and replay (E3).
- Output files belong to their session: they are exported and deleted with it (S9) and never copied into logs (T9). Nothing accumulates after a session is deleted.
- Reading the session's own output folder is always allowed by policy, and every agent that can receive a cut output has `read` and `grep`.

Open points for the Stage 3 and Stage 5 design notes (a microcontroller keeps no output files: it runs no session, user 2026-12-05): how large a remote tool's output may be before the remote node stops sending it. A remote tool's output comes back to the calling session and is saved there like any other output.

## Names and display

- Internal names follow the providers' rules for function names (letters, digits, `_` and `-`, at most 64 characters): core tools have plain names, toolset tools are `toolset__tool`, and MCP tools are `mcp__server__tool`, as in Claude Code. A remote tool's id starts with its node's id (not the device's display name), as in `remote__desktop3__files__read`.
- Display names exist only in the UI: `Toolset.Tool` in PascalCase with the key argument, such as `Docs.Read(hello.md)`; a remote node goes in front, as in `Remote(desktop3).Docs.Read(hello.md)`; a raw MCP tool keeps its own name behind its server, as in `MCP(github).create_issue`, and the two combine, as in `Remote(server1).MCP(github).create_issue`. Display names stay English in both UI languages. `message` renders as a bubble, and an accepted `finish` is not shown ([UI design](../../docs/design/ui.md)).

## Rejected alternatives

- Loading definitions into the provider's tool list on demand: it breaks the cache from that point on (M2), and function names cannot carry forms like `Remote(desktop3).Edit`.
- Native tool search on providers that have it (Anthropic, OpenAI's Responses API): it would give the model two different contracts; the user chose `use_tool` everywhere for simplicity.
- A directory of all toolsets in the session-start snapshot: it grows with the catalog, and its changes flood the session with notices.
- A `node` argument on the core file tools and on `use_tool`: the model has to know what each node allows and gets it wrong, for example by trying to edit files on a node that only allows reading (user, 2026-11-18).
- Fixed result counts and page sizes, set per agent type: more settings than needed, where the output threshold covers every tool with one rule (user, 2026-11-18).
- Every tool behind one dispatcher, `message` and `finish` included: a message must stream and a finish must be checked, and the base file tools are used too often to cost a lookup each time.

## Who decided what

- The user, on 2026-12-07: switches on every tool, operated by the character too; presets that set them; evidence from the ledger for high-risk operations; context surgery and a cache check ([0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md)).
- The user, on 2026-11-18: the message and finish rules (M5); toolsets in NL's format, MCP servers usable directly, and a skill that converts them; tool search as the core; `use_tool` on every provider; the tool finder as a preset agent with catalog tools of its own; no result counts or page sizes, only the output threshold (M7); every tool output saved as a file of the session; no node argument on any tool, with each node's offer listed as its own toolsets; the core tools as listed above, approved after a summary on 2026-11-18, with with file search split into `glob` and `grep`; remote tools registered in the catalog while their node is online; the display names; internal names by the providers' standard.
- The agent's proposals, which the user has not contradicted and which the Stage 3 and Stage 5 design notes settle: the core tools' exact names and schemas; the silence argument's values; `finish` carrying the result of forks and tasks, which cannot call `message`; the category list; the threshold values; look before calling; serving third-party NL toolsets over the MCP protocol; the defaults for raw MCP servers; the query forms.

**Why:** A tool list that never changes keeps the prefix cacheable (M2), and an identical system prompt and core tool list on every node may let all sessions share one cached prefix through the gateway's key, which the provider-cache spike measures. Keeping the catalog out of the prompt keeps thousands of tools on many nodes usable for a small model (E5); the user raised the scale problem on 2026-11-18. The output threshold protects every context with one rule instead of a limit per tool. One contract serves every provider (E5), and DeepSeek has no native tool search. Third-party descriptions reach the model as untrusted tool results (T6), not as tool definitions, and looking before calling stops blind calls with side effects (T7).

**How to apply:** Build the core tools, `tool_search`, and `use_tool` in Stage 3 over the built-in toolsets; add NL toolsets from third parties, MCP servers, the conversion skill, remote toolsets, and the tool finder in Stage 5. Never change the tool list within a session. Settle the proposals above with the user in those stages' design notes before building on them.

**Evidence:** User statements in conversation, 2026-11-18. Claude Code's ToolSearch as described at https://dev.to/oldeucryptoboi/how-tool-search-defers-tools-to-save-tokens-3ln5 and https://code.claude.com/docs/en/mcp; OpenAI's tool search (namespaces, loaded definitions placed at the end of the context to keep the cache, fewer than ten functions per namespace recommended) at https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/tool-search; DeepSeek's lack of it in [[deepseek-reference-provider]]; all read 2026-11-18.

**Recheck when:** The Stage 3 or Stage 5 design note settles the proposals; the provider-cache spike measures whether sessions share a prefix; a provider changes how tools can be loaded; tool counts or failure rates show that a limit is wrong.
