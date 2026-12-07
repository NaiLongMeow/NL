# NL Architecture

> Status: every end has a project skeleton, CI, and a release pipeline. The desktop app's screens and its pet run as a prototype on scripted data, and the gateway's two sites exist as shells; the agent loop, the harness, the gateway's services, and the firmware's loop are not built yet. This document describes the design every stage builds toward. The design notes under [docs/design/](design/) hold the details, and where this overview and a note differ, the note is right.

NL (NaiLongMeow) is an open-source, distributed agent harness built for companionship and entertainment. One account is one user, whose character lives across the user's devices (a desktop app with a desktop pet, a phone, a server, and small ESP32 gadgets) with one shared memory. Every end runs the same agent loop. The harness above it (sessions, compaction, memory, the tool system) runs on every node that has room for it, and at the gateway for a microcontroller, which has none. Any node can use what the others have: their tools, sub-agents that run on them, and remote environments.

## Design principles

- **Contracts first (P1, P4).** Ends meet only through contracts specified in the repository: the gateway's API and the Protobuf messages under `proto/`. Any end can be replaced or rewritten on its own, including in another language. Contracts evolve additively.
- **One loop everywhere, one harness interface (P2, P3, P6).** Every end, a microcontroller included, runs a session's agent loop: it waits for the user's input, notices, and wakes, runs the steps of a turn until `finish`, and waits again. Desktop, phone, and server nodes run the harness above the loop in the same process; a microcontroller has neither the memory nor the storage for it, so its harness runs at the gateway, behind the same interface. Nodes differ in hardware and in the capabilities they declare, and work is routed by capability, never by device type.
- **Distributed means using what other nodes have (S8).** Every node can call remote tools, hand work to remote sub-agents, and use remote environments, such as a temporary Linux environment allocated on demand for a development task. Weak devices depend on this most, but every node uses it.
- **Execution on nodes, memory at the center (S1 to S5).** Sessions run on nodes. One shared file system per account, behind the gateway, holds durable memory and every conversation summary. Continuity across devices comes from memory and summaries, never from synchronizing transcripts.
- **The gateway is trusted and required (S6, S7, T1 to T3).** Every node signs in to a gateway. Its service core makes every model request: nodes speak one NL protocol to it and know no provider. It holds the API keys in its vault, stores each account's shared file system, delivers notices, and routes calls between nodes. Accounts are sealed from one another, every connection is encrypted in transit, secrets are encrypted at rest, and anyone can run their own gateway.
- **Gateway first, direct routes last (S8).** Nodes reach one another through the gateway. Direct routes between nodes are an optimization added in a later stage, never a prerequisite for nodes to work together.
- **Third-party code out of process, imported content in a sandbox (T8, M6).** Third-party tools are MCP servers that run as separate processes or remote services, never code loaded into the node process. An avatar's code rendition runs only inside a strict browser sandbox.
- **No approvals (product rule 11, T7).** Nothing asks the user to approve an action or to review one for safety. Actions that touch the physical world, spend money, contact other people, or delete data pass automatic checks outside the model instead: policy, limits, sandboxes, and automatic review.
- **Logic that agents can test (E1 to E5).** The loop, the harness, and the link are Rust crates without I/O, driven by events, with deterministic fakes for models, speech, clocks, the gateway, and remote nodes, so every end can be built and tested from the command line without hardware or paid services.

## System overview

```
                  ┌─────────────────────────────────────────────────┐
                  │                     Gateway                     │
                  │  Sign-in · Vault · Model service and adapters   │
                  │  Shared file system · Notices · Call routing    │
                  │  Harness for microcontrollers' sessions         │
                  └────────────────────────┬────────────────────────┘
                                           │ authenticated and encrypted
                                           │ (gateway first; direct routes later)
        ┌────────────────────┬─────────────┴───────┬────────────────────┐
        │                    │                     │                    │
   Server node          Desktop app            Phone app            ESP32-S3
   (`nl-node`:          (Tauri 2: main         (Flutter;            (firmware: link,
    loop and            window, pet, loop      loop and harness;    loop, audio, cues;
    harness)            and harness)           Stage 7)             harness at gateway)
```

With a gateway account, any single node is a complete companion: the desktop app, a phone, or an ESP32 on its own, whose sessions, memory, and tools the gateway keeps (S7). More nodes add senses, tools, and compute to the same character.

## Sessions, memory, and summaries

### Where state lives

| State | Where it lives | How it moves |
|---|---|---|
| The agent loop | Every end, microcontrollers included | Does not move |
| The harness: sessions, compaction, memory access, the tool catalog | Desktop, phone, and server nodes; the gateway for a microcontroller's sessions | Does not move |
| Session JSONL (append-only) | Device session: on its node, or at the gateway for a microcontroller, which keeps no transcript. Shared session: at the gateway | A device session's JSONL is never synchronized. A shared session's JSONL is appended to by the device that runs the current turn, one turn at a time |
| Memory | Plain files in the account's shared file system behind the gateway | Urgent memory is pushed at once as a notice; normal memory is organized at a pause and digested to other sessions |
| Summaries | The read-only `/compacts/` folder of the shared file system | Every summary of every kind (mark, compact, autocompact, archive) is stored there; the gateway makes the archive summary itself when a node goes away |
| Last request of each session | At the gateway | Recorded as the gateway's service core makes each request |
| Node capabilities | Declared by each node, listed at the gateway | Used remotely as tools, sub-agents, or environments |
| Timers and monitors | In their session | Fire into it; the user's End session cancels them |
| Routines and cloud monitors | At the gateway, per account; cloud monitors run on monitor nodes | A schedule or a webhook starts or continues a session |

### Sessions and checkpoints

- **Short-lived sessions (S5).** Sessions lean toward a single use. A session idle for a while archives itself: it is summarized, and the summary is what a later session carries on from. Users do not manage long lists of topics.
- **Device sessions and shared sessions (S2).** A **device session** belongs to one device, runs there, and has that device's tools at hand; its JSONL stays on that node, or at the gateway for a microcontroller. A **shared session** belongs to the account: every device lists it and can open it, its JSONL lives at the gateway, and each turn the user starts runs on the device the user is at, with a notice telling the harness which device that is so that it picks the right tools. A routine's run is a shared session in the gateway's harness unless the routine is pinned to a node ([0004](design/0004-timers-monitors-and-routines.md)).
- **Append-only checkpoints, rewinding, and branches (S2, M2, M3).** Every JSONL line carries an `id`, a `parentId`, and a flag saying whether it belongs to the prompt history. Every step of the loop is a checkpoint. Rewinding or editing a message appends a new line and deletes none; the prompt is built from the path to the current head, so recent checkpoints can still reuse the provider's prefix cache. A **branch** copies a session's path into a new, independent session. With **context surgery** (decided 2026-12-07, designed in [0005](design/0005-tools-ledger-context-surgery-presets.md), awaiting approval) the character edits a copy of its context and reloads it with a note; the edited conversation is appended as a new path, so nothing is deleted.

### Prompt layout, tools, and forks

- **A stable English prefix (M1, M2).** System prompts, tool descriptions, notices, and fork instructions are English; the system prompt states the language the character replies in. No tool's description, usage, or result prescribes a workflow, so that the character's judgment stays its own (decided 2026-12-07). Within a session the prompt only grows at the end (system prompt, fixed tool definitions, the memory snapshot taken at the session's start, the conversation, notices as they arrive), so that the provider's prefix cache can be reused. Only a summary starts a new prefix, and a context surgery's reload changes the prompt only from its first edit on.
- **The message, ask, and finish tools (M5).** The character speaks to the user only through the `message` tool, whose arguments stream into a bubble, speech, or a notification, and asks the user to decide something with the `ask` tool. Text written outside tool calls is working text, shown only in a conversation's full view. A turn ends only through `finish`, which must say so explicitly when the turn stays silent.
- **A fixed set of core tools (M6, M7).** The main agent's core tools are the same on every node and provider, and a session offers those its preset switches on (every tool and toolset can be switched on and off, by the user, a preset, and the character, decided 2026-12-07; [0005](design/0005-tools-ledger-context-surgery-presets.md)): `message`, `ask`, `finish`, the file tools `read`, `write`, `edit`, `glob`, and `grep`, `shell`, `web_search`, `web_fetch`, `tool_search`, `tool_search_agent`, `tool_use`, `skill`, `subagent`, `remote_agent`, `stop`, and the context tools `mark` and `compact`. These are working names; Stage 3 fixes them. These 20 are the core tools, `skill` added by the user the same day, and the number stays: none is added without the user, and a new tool goes into the catalog, in a toolset or on its own (decided 2026-12-07). The Minimal preset offers only `message`, `finish`, and `shell`, which runs a command in the shell its argument picks among those the device offers: Git Bash, the system bash, zsh, PowerShell, the user's own, or the **built-in shell**, in which every other tool is a command that works like a command-line tool, as in `n_tool_search calendar` (decided 2026-12-07). A built-in agent, such as the tool search agent, has a fixed set of its own. Every other tool is found with `tool_search` and called with `tool_use`, so the prompt's prefix stays the same however many tools exist: the node's built-in toolsets, other nodes' toolsets while those nodes are online, installed NL toolsets, MCP servers, and hidden toolsets such as timers and routines. Every tool output is saved whole as a file of the session. When it is larger than the output threshold, which lies below the compaction threshold, the context gets its beginning and its end, as much as fits, with the file's path and size, and the model reads the rest from the file, so one large output never fills the context.
- **Forks (M4).** Background work that needs the whole conversation runs as a **fork**: the parent session's exact prompt plus one appended instruction, so that it can reuse the provider's prefix cache and run without blocking the main turn. The memory judgment, the organizing fork (at most one at a time), and summaries are forks; a summary the model writes itself needs none.

### Memory, summaries, and carrying on

- **Urgent memory (S4).** When something cannot wait, the harness writes it to the shared file system at once. The gateway pushes it to every running node, and each harness appends it as a notice (addressed to the harness, not the user) at the next step of its running sessions.
- **Normal memory (S4).** When a stretch of conversation pauses, a judgment fork decides whether anything should be remembered; the JSONL records the judgment as bookkeeping that never enters the prompt. If so, an organizing fork updates the memory files and hands their core content back to the main session as a notice, and other running sessions receive a digest at their next turn. Every memory records where it came from: the user, an inference, or a tool (T10).
- **Four kinds of summary (S5).** A **mark** summarizes a part of the work the model has finished: the model calls `mark`, the summary is appended, and nothing is removed yet. A **compact** replaces the context with a summary when the model judges the earlier context no longer needed (`compact`), or when the user asks for one with Summarize now. An **autocompact** happens when the context reaches the compaction threshold, which follows the context length. An **archive** summary is made when a session is archived: it was idle, the user ended it, or the gateway compacted it for a node that went away, and the summary names which. Each kind enters the next context with its own framing, because each tells the model something different about what came before, and every summary is stored in `/compacts/` ([0003](design/0003-modules-entries-and-context-tools.md), section 4).
- **Dropping marked stretches.** A marked stretch leaves the context only when the context is rebuilt: when it is full, before any autocompact, or when the provider's cache has already gone cold, so that the rebuild costs no extra cache miss. The latest summaries stay in full; older ones become one line each in an index that points to `/compacts/`, where the model can read them.
- **Archiving when idle.** By default (Auto), an idle session is archived before its cache expires only when the conversation since its last mark is longer than the archiving threshold (128K tokens by default, at least 32K, at most the context length); otherwise it waits three days. Auto counts on a cache lifetime that the user sets, 3 days by default. An idle time the user picks is kept as it is.
- **Carrying on.** Another node carries a conversation on by starting a new session from a summary plus shared memory, or searches past summaries as an archive. When a node goes away without closing its session, the gateway makes the archive summary from the last request it recorded for that session.

### Remote capabilities (S8)

A node uses what another online node of the same account has, through the gateway, in three ways:

- **Remote tools.** A call is short and answered at once. Each node's toolsets appear in the catalog while it is online and hold only the tools its policy allows (T7); no tool takes a node argument but `remote_agent` (below).
- **Remote sub-agents.** A task runs in a session of its own on another node and returns a result. A task dispatched to another session belongs to the session that runs it and carries on even if the session that dispatched it closes. The character reaches other nodes' agents in two ways (decided 2026-12-07). Each node that supports sub-agents has a sub-agent tool of its own, one tool per node: as with the local `subagent`, its sub-agent calls back when it is done, can be stopped by force, and stops when its caller's session closes. `remote_agent`, one core tool, gives a task to a session on a node it names, an existing one or a new one, and can fork its own context there; the task carries on when the caller's session closes.
- **Remote environments.** A node can use an environment allocated for it, such as a temporary Linux environment for a development task.

### Timers, monitors, and routines

Scheduled and event-driven work comes in three places ([0004](design/0004-timers-monitors-and-routines.md)); the model manages all of it through hidden toolsets.

- **Session timers and monitors.** A timer fires into its session later, at most 30 days ahead and at most 50 per session, as in Claude Code. A monitor watches a source, such as a command's output, a file, or a device's sensor, for at most 24 hours, and each event becomes a notice; `stop`, the core tool that stops every kind of background task, stops it sooner (decided 2026-12-07). Neither keeps its session from archiving: one that fires afterwards carries the session on from its archive summary. The user's End session cancels them.
- **Routines.** Saved prompts kept at the gateway, started by a schedule or a webhook, so they run while the user's devices are off. Each run starts a new session by default or continues one, in the gateway's harness unless the routine is pinned to a node. Nothing polls a source for changes.
- **Cloud monitors.** Programs the model writes that run sandboxed on monitor nodes, are metered by what they actually use, and call a routine's webhook when what they watch changes.

Routines and cloud monitors take effect as soon as the model creates, changes, or deletes them, and an undo card lets the user take the change back. Run limits and the free allowance are set by whoever operates the gateway. A Routines screen in the desktop app and the user site is planned.

## Security and trust model

- **A trusted gateway, disclosed honestly (T1).** The gateway signs users in, holds the API keys, makes the model requests, and stores each account's shared file system and the last request of each session. Whoever operates a gateway can read what is stored on it. Users are protected by sealed accounts (S6), encryption in transit (T2), secrets encrypted at rest (T3), and the option to run their own gateway (E6).
- **Signing in and enrolling ([0002](design/0002-gateway-trust-and-admin.md), approved 2026-12-05).** People sign up by invitation and sign in with a password; account recovery and open sign-up wait until the gateway can send mail. Operators use a separate admin site, whose login the deployment chooses: a password by default in Stage 2, passkeys when configured. A host command-line tool with every authority initializes a new gateway (`nl-gateway init`) before either site answers. A node enrolls with the OAuth device authorization grant: it shows a code, and the person confirms it in a browser signed in to their account, so no password is ever typed into a device. Every node's credential can be revoked at once, and every enrollment is shown on the user's other nodes (T2). In production the user site and the admin site are served over HTTPS on distinct host names, not only on distinct ports, and an operator's console cannot read users' private content or act as them.
- **Authenticated sockets (T5).** Listening sockets bind to loopback by default and require authentication, loopback included. The exceptions are a health probe that reveals only liveness and version, and the gateway's rate-limited sign-in endpoints.
- **Keys stay in the vault (T3).** Provider API keys are stored encrypted in the gateway's vault, used by its service core, and never read back through any interface, by a browser or a node. They never appear in nodes, logs, or crash reports.
- **Untrusted input and automatic checks (T6, T7, T9).** Network frames, packs, files, tool results, and model output are validated with size limits. Text from tools, files, the web, or other people reaches the model marked as untrusted data and is never merged into system instructions. Because a model can still be misled, actions that touch the physical world, spend money, contact other people, or delete data also pass a policy check outside the model. The check never asks the user: an action it refuses fails with the reason, which goes back to the model. For some high-risk operations the character cites the user's own words as evidence, taken from the **ledger**, the account's tamper-evident archive at the gateway of every message the user really sent, signed on the device that took it and checked by every device so that no one in the middle can replace it, and an automatic review checks that they allow the call; nothing else counts as what the user said, since a session's JSONL is a file anyone can edit (decided 2026-12-07; [0005](design/0005-tools-ledger-context-surgery-presets.md)). The shell comes in a sandboxed and an unsandboxed version, and a cloud node defaults to the sandboxed one and can be set to allow only it (decided 2026-12-07). A device enforces its own safe ranges and returns to a safe state when it loses its connection. Logs omit conversation text, memory, audio, and secrets by default.

## Modules and components

### Modules

The code is cut into these modules ([0003](design/0003-modules-entries-and-context-tools.md), section 2). Only some of them exist yet.

| Module | Crate | Today | Runs on | What it holds |
|---|---|---|---|---|
| Contracts | `nl-proto` | Exists | Everywhere, `no_std` included | The messages between the ends, to which the NL model protocol and the harness protocol are added in Stage 3 |
| Link | `nl-link` | Planned, Stage 3 | Every end; `no_std` with `alloc` | The node's side of the gateway connection: credential, reconnection, streams, notices; remote calls go out and come in through it |
| Loop | `nl-core` | Planned, Stage 3 | Every end; `no_std` with `alloc` | A session's agent loop: runs a turn's steps until `finish`, routes each tool call, enforces the message, ask, and finish rules, interrupts, and cues; reaches the harness through one interface |
| Shared file system | `nl-fs` | Planned, Stage 4 | A client on every harness node; the store in the gateway | Paths and their rules (`/memory/`, the read-only `/compacts/`), versioned writes, the node's cache |
| Harness | `nl-harness` | Planned, Stage 3 | Desktop, phone, and server nodes; the gateway, for microcontrollers' sessions | Sessions, checkpoints, compaction of every kind, forks, memory, the output threshold, and the tool system |
| Gateway | `nl-gateway` | Exists as a skeleton | The server | See below |
| Pack checks | `nl-assets` | Exists | The desktop app | The file rules of avatar packs and the Live2D runtime |
| Direct routes | `nl-transport` | Exists as a skeleton | Nodes, from Stage 8 | Direct routes between nodes; the connection to the gateway is `nl-link` |

The shells are `apps/desktop` and `nl-node` (link, loop, file system client, and harness) and `firmware/esp32` (link, loop, audio, cues, and its own affordances). Dependencies point one way: the harness uses the loop, the file system, and the link; the loop uses only the protocol's types; so the firmware links the link and the loop and nothing more. The shared Rust crates serve NL's own ends; the contract is the protocol and the gateway's API (P1).

### Gateway (`nl-gateway`)

- One Rust binary (`axum`) backed by **PostgreSQL** and **Redis**, its only required external services (E4).
- **The service core.** It speaks the NL model protocol to nodes and each provider's own protocol upstream, through one adapter per provider, DeepSeek first. The translation is deterministic, so the same request always produces the same upstream bytes and the provider's prefix cache keeps working. It holds the keys, enforces usage limits, records each session's last request, and counts cache hits. Speech recognition and synthesis go through it too.
- Also: accounts, sign-in, and enrollment (0002); the shared file system's store; notices; routing of remote calls (tools, sub-agents, environments); shared sessions' JSONL; the harness for microcontrollers' sessions; routines and their triggers; and push to phones, which only wakes the app and carries no conversation text.
- It serves a user site (sign-in, account, devices, usage) and an admin site (keys, accounts, limits), built from components shared with the desktop app.

### Desktop app (`apps/desktop`)

A Tauri 2 application with a React and TypeScript frontend and a Rust backend:

| Part | Responsibility |
|---|---|
| Main window | Sessions (shared and device), memory, character and avatars, tools, devices, usage, and settings |
| Desktop pet window | A transparent, frameless, always-on-top window showing the character with its cues, a right-click menu, dragging, and click-through |
| Rust backend | Will run the local node (link, loop, and harness) from Stage 3; until then the screens run on scripted data. The tray uses Tauri's built-in tray icon; starting at login uses the official autostart plugin |

Closing the main window hides it while the pet is visible; quitting exits both. Tauri was chosen over Flutter on the desktop because both windows share the web-based `web/stage` renderer without webview z-order limits, the Rust core runs in the same process without a bridge, and transparent multi-window support, the tray, starting at login, and updates are first-party.

### Phone app (`apps/client`, Stage 7)

- Flutter for Android and iOS, with the Rust loop and harness bridged through `flutter_rust_bridge` v2.
- A harness node like the desktop (P2). The operating system may suspend the app in the background, so the phone hands long work to other nodes while it can still run (S8), and push notifications only wake it: their payload carries no conversation text.
- Shares the design tokens from `design/tokens.json` and will embed `web/stage` to draw the character.

### Server node (`nl-node`)

- The loop and the harness, headless on a server or in a container (`docker/`), offering always-on compute, toolsets, sub-agents, and environments to the account's other nodes.
- Third-party extensions connect as MCP servers (separate processes or remote services, T8), never as code loaded into the node.

### Microcontroller (`firmware/esp32`)

- Target family: ESP32-S3, with PSRAM for audio; the board is chosen at the start of V2.
- Firmware: Rust with `esp-idf-svc`, using ESP-SR and ESP-ADF for the wake word and audio.
- Runs the link and the loop in bounded memory (P6), plus the wake word, capture and playback, cues on its LEDs or screen, and its own affordances within their safe ranges (T7). Its harness is at the gateway: at each step the loop sends what is new (the user's input and the results of the tools it ran), and the gateway appends it to the session's JSONL, builds and sends the model request, and streams the events back. The loop handles `message`, `ask`, and `finish` itself, sends the other core tools to the gateway, and calls other nodes' tools remotely. The device keeps no transcript, tool outputs, or files ([0003](design/0003-modules-entries-and-context-tools.md), section 3).
- Speech recognition and synthesis go through the gateway, as model requests do.
- Connects to the gateway over an authenticated, encrypted connection. Firmware accepts only signed images and can roll back a bad one (T8), and the paths an old device needs to sign in and update stay backward compatible (P5).

## Connectivity

Nodes communicate through the gateway first (S8). Every node keeps an authenticated, encrypted connection to the gateway, which carries notices and remote calls and relays traffic across NATs without any setup.

Direct routes between nodes (local network discovery, or QUIC or WebRTC hole punching through candidates such as `iroh` or `str0m` and `webrtc-rs`) are an optimization added in Stage 8, to cut latency for local audio or large transfers. When no direct route is available, traffic goes through the gateway.

## Avatars and asset packs

Characters are drawn by `web/stage`, which the desktop pet and the desktop main window use now and the phone app will embed. The built-in default avatar is a ball drawn by each client; NL ships no third-party character art or voices.

The desktop pet has two modes that the user picks:

- **Light mode:** the built-in ball, or an avatar's **code** rendition (a sandboxed HTML, JavaScript, CSS, or WebAssembly page that hears the cues; preferred when present) or its **image** rendition.
- **Live2D mode:** an avatar's Live2D model. When the chosen avatar cannot be shown in Live2D mode, the pet falls back to its light rendition and then to the built-in ball.

Users add avatars themselves. An **avatar** is a folder holding an `avatar.json` manifest and the files it names, in the format published with the `nl-avatar` agent skill ([skills/nl-avatar/references/format.md](../skills/nl-avatar/references/format.md); user guide in [docs/avatars.md](avatars.md)), and an agent with that skill usually converts the user's art and checks it. Each rule has a single source:

| Rule | Implementation | Consumers |
|---|---|---|
| File rules: allowed extensions, file count, and size limits | `skills/nl-avatar/scripts/lib/rules.json` | The skill's checker and `nl-assets` (the app's security boundary) |
| Manifest rules: schema, cue mappings, referenced files, Live2D names | `skills/nl-avatar/scripts/lib/format.ts` | The skill's checker, the desktop avatar list, `web/stage` |

- **Data and the sandbox (T8).** Image and Live2D renditions are data; the desktop's `nlavatar` URI scheme serves only files that pass the `nl-assets` rules and never follows links out of the avatar's folder. A **code** rendition runs inside a sandbox of four parts: a frame with `sandbox="allow-scripts"` (an opaque origin), a content-security policy on every pack file that lets the page load only its own pack's files, the windows' own `frame-src` and `script-src` policy, and a script that removes the WebRTC constructors in frames with an opaque origin. Checking an avatar's format and files does not make its code trustworthy, and one known gap remains, documented in [docs/avatars.md](avatars.md): on WebView2 a blocked frame navigation still resolves the name and opens a TCP connection before it is stopped. Install code avatars only from people you trust.
- **Attribution.** `avatar.json` may record the author, the license, and the source; the avatar list shows the author and the license.
- **The Live2D runtime is never in the repository and never shipped by NL.** Cubism Core and the Cubism Web Framework stay outside the repository. Users install the runtime themselves into the `live2d-runtime` folder beside their avatars folder (or with the `nl-avatar` skill), and every build loads it from there. Development builds may also point `NL_DEV_LIVE2D_RUNTIME` and `NL_DEV_AVATARS` at local folders.
- **Character packs (Stage 6)** will combine a persona, voice settings, and an avatar, checked by `nl-assets`. Sessions start from **presets** (decided 2026-12-07): instructions, tool switches, whether to use the memory, and several looks; a **template** is a questionnaire whose answers build a preset through logic written in Jinja; other apps' formats are not read, and agents convert them; both are shared as files in standard formats, and [0005](design/0005-tools-ledger-context-surgery-presets.md) proposes that presets take the character packs' place.

## Testing

Untested code does not land: every change to behavior ships with automated tests that run without hardware or paid API keys (E1, E2). Some of the checks below run in CI today; the others are required as their part is built.

| Part | In CI today | Required as the part is built |
|---|---|---|
| Rust workspace | `cargo fmt`, `cargo clippy`, `cargo test` | Deterministic fakes for models, clocks, the gateway, and remote nodes; disposable PostgreSQL and Redis for the gateway's tests; JSONL replay tests (E3) |
| Firmware (`firmware/esp32`) | A release build for the ESP32-S3, `rustfmt` | Host tests for its logic; what still needs a real device stated in each pull request |
| Phone (`apps/client`) | `dart format`, `flutter analyze`, `flutter test`, Android and iOS builds | Golden tests of the screens (Stage 7) |
| Desktop (`apps/desktop`) and web (`web/`) | `pnpm -r run typecheck`, `test` (Vitest and Testing Library), and `build`; desktop bundles built on Linux, Windows, and macOS | Window behavior (transparency, dragging, click-through) checked by hand on each system; so far only on Windows 11 |
| Protocol (`proto/`) | `buf lint`, `buf format`, and `buf breaking` on pull requests | |

## Repository layout

See [README.md](../README.md#repository-layout) for the directory map and development commands.

## Design notes and open spikes

The settled designs are in [docs/design/](design/): the UI of every end ([ui.md](design/ui.md)), the gateway's trust and administration ([0002](design/0002-gateway-trust-and-admin.md)), modules, microcontrollers, and the context tools ([0003](design/0003-modules-entries-and-context-tools.md)), and timers, monitors, and routines ([0004](design/0004-timers-monitors-and-routines.md)). Proposed and awaiting approval: tool switches, the ledger and evidence, context surgery, and presets ([0005](design/0005-tools-ledger-context-surgery-presets.md)).

Questions left to time-boxed spikes before the stages that need them:

- **Provider cache:** how DeepSeek's prefix cache behaves through the gateway, for forks, and across the devices of a shared session (before Stage 3).
- **Mobile toolchain:** agents building Flutter and Rust for Android and iOS (before Stage 7).
- **Direct transport:** `iroh` against WebRTC (`str0m` or `webrtc-rs`) for direct routes between nodes (before Stage 8).
- **Voice latency** (at the start of V1).
- **Device harness** (at the start of V2): on the board chosen then, whether the link, the loop, encrypted streaming, the wake word, and audio fit its budgets in operation.
