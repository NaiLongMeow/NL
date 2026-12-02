# NL Architecture

> Status: every end has a project skeleton, CI, and a release pipeline, and the desktop UI shells are under active development; the backend harness and gateway are not implemented yet. This document describes the settled architecture that every stage builds toward.

NL (NaiLongMeow) is an open-source, distributed agent harness built for companionship and entertainment. One account is one user and one character living across all of the user's devices—a desktop app with a desktop pet, a phone, a cloud node, and small ESP32 gadgets—with one shared memory. Every node runs the same harness core, and a node that lacks a capability borrows it from another node.

## Design principles

- **Contracts first (P1, P4).** Ends meet only through contracts specified in the repository: the gateway API and the Protobuf definitions under `proto/`. Any end can be replaced or rewritten independently, including in another language. Contracts evolve additively.
- **Every node runs the harness (P2, P3, P6).** Desktop, server, phone, and ESP32 all run the same harness core through the same interface. Nodes differ in hardware and declared capabilities, not in kind; code routes work by capability rather than device type.
- **Distributed execution, central memory (S1–S5).** Sessions and tools execute on nodes. One shared file system per account behind the gateway holds durable memory and conversation compacts. Continuity across devices comes from shared memory and compacts, never from synchronizing divergent transcripts.
- **The gateway is trusted and required (S6, S7, T1–T3).** Every node signs in to a gateway. The gateway handles authentication, holds API keys in its vault, proxies model and speech requests, stores each account's shared file system, delivers notices, and relays traffic between nodes. Accounts are strictly sealed from one another, all connections are encrypted in transit, secrets are encrypted at rest, and anyone can self-host the gateway.
- **Gateway first, direct routes last (S8).** Nodes reach one another through the gateway by default. Direct peer-to-peer routes are an optional optimization added later, never a prerequisite for nodes to work together.
- **Out-of-process extensions and sandboxed content (T8, M6).** Tools beyond the fixed core are MCP servers running as separate processes or remote services—never third-party code loaded into the node process. Imported avatar code renditions run only inside a strict browser sandbox.
- **Agent-operable toolchains and testable logic (E1–E5).** Business logic sits in I/O-free Rust crates with deterministic fakes for models, speech, clocks, the gateway, and remote nodes so every end can be built and tested headlessly from the command line.

## System overview

```
                 ┌────────────────────────────────────────────────┐
                 │                    Gateway                     │
                 │  Sign-in · Vault & model proxy · Shared FS     │
                 │  Notices · Capability registry · Relay         │
                 └───────────────────────┬────────────────────────┘
                                         │ Authenticated TLS (gateway first;
                                         │ direct routes optional later)
       ┌───────────────────┬─────────────┴───────┬──────────────────┐
       │                   │                     │                  │
 Cloud node            Desktop app            Phone app          ESP32-S3
 (`nl-node`,          (Tauri 2: main         (Flutter +         (Rust +
  headless)            window + pet +         embedded           ESP-IDF +
                       embedded harness)      harness)           embedded harness)
```

With a gateway account, any single node—a desktop app, a phone, or an ESP32 on its own—is a complete companion. Additional nodes add senses, tools, and compute to the same character.

## Sessions, memory, forks, and compacts

### Where state lives

| State | Where it lives | How it moves |
|---|---|---|
| Harness loop, tools, local devices | On each node (a node may run several sessions at once) | Does not move |
| Session JSONL (append-only) | Device session: on its node. Shared session: at the gateway | Device session JSONL is never synchronized; a shared session's JSONL is read and appended to by whichever device runs the current turn |
| Memory | Plain files in the account's shared file system behind the gateway | Urgent memory is pushed at once as a notice; normal memory is organized at a pause and digested to other sessions |
| Compacts | A read-only folder in the shared file system | Uploaded when a session closes or archives; produced by the gateway if a node vanishes |
| Last request of each session | At the gateway | Recorded automatically as requests pass through the model proxy |
| Node capabilities | Declared on each node, indexed at the gateway | Invoked remotely as a tool call or dispatched as a task |

### Short-lived sessions, shared vs. device sessions, and checkpoints

- **Short-lived sessions (S5).** Sessions lean toward a single use and archive themselves by compacting after an idle period, so users do not manage long lists of topics.
- **Device sessions and shared sessions (S2).** A **device session** belongs to one device, runs there, keeps its JSONL locally, and uses that device's local tools. A **shared session** belongs to the account: every device can list and open it, its JSONL lives at the gateway, and each turn runs on whichever device the user is currently using (with a notice telling the harness which device is active so it picks the right remote tools).
- **Append-only checkpoints, rewinding, and branches (S2, M2, M3).** Every JSONL line carries an `id`, a `parentId`, and a flag marking whether it belongs to the prompt history. Every step of the loop is a checkpoint. Rewinding or editing a message appends a new head/message line without deleting prior lines; the prompt is built from the path to the current head, preserving provider prefix-cache hits for recent checkpoints. A **branch** copies a session's path into a new independent session.

### Prompt layout, tools, and forks

- **Stable English prefix (M1, M2).** System prompts, tool descriptions, notices, and fork instructions are written in English; the system prompt states the character's reply language. Within a session, the prompt only grows at the end (system prompt → fixed tool definitions → session-start memory snapshot → conversation → appended notices) so provider prefix caching stays effective.
- **Message, question, and finish tools (M5).** The character speaks to the user only through the `message` tool (streamed into bubbles, speech, or notifications) and asks structured questions with the `question` tool. Text written outside tool calls is working text visible only in the full view. A turn ends only through `finish`, which must state deliberate silence explicitly.
- **Fixed core tool surface (M6, M7).** Every session exposes the same small core toolset (`message`, `question`, `finish`, base file tools, web search/fetch, `tool_search`, `use_tool`). Additional local, remote, and MCP tools belong to toolsets discovered via `tool_search` and invoked via `use_tool`, keeping the prompt prefix constant regardless of how many toolsets exist. Every tool output is saved to a session file and truncated above an output threshold below the compaction threshold so one large result never fills the context.
- **Forks (M4).** Background work that needs the full conversation runs as a **fork**: the parent session's exact prompt plus one appended instruction, hitting the provider's prefix cache without blocking the main turn. Three operations run as forks: the memory judgment, the organizing fork (at most one at a time), and compaction.

### Memory flows and compaction

- **Urgent memory (S4).** When something cannot wait, the harness writes it to the shared file system immediately. The gateway pushes it to every running node, and each harness appends it as a notice (not a user notification) at the next step of its running sessions.
- **Normal memory (S4).** When a stretch of conversation pauses, a judgment fork decides whether anything warrants remembering (recorded in JSONL as bookkeeping only, never entering prompt history). If so, an organizing fork updates memory files and returns its core content to the main session as a notice; other running sessions receive a digest on their next turn. Every memory records its provenance (user, inferred, or tool; T10).
- **Compaction and carrying on (S5).** A session compacts when it reaches the compaction threshold and when it closes or idles out. The closing compact is uploaded to the read-only compacts folder in the shared file system. If a node disconnects without closing, the gateway uses the last request it captured for that session to run the compact itself. Another node can carry on a conversation by starting a new session from an uploaded compact plus shared memory, or search past compacts as an archive.

### Remote capabilities and task dispatch

A node that lacks a local capability calls another online node of the same account in one of two sizes (S8):

- **Remote tool call:** short, synchronous from the caller's point of view, governed by the target node's own permission policy (T7).
- **Dispatched task:** work handed to another session (on the same node or a remote node) that accepts tasks, or to a newly started session. Unlike a sub-agent bound to its parent's lifetime, a dispatched task belongs to the session running it and continues even if the dispatching session closes.

## Security and trust model

- **Trusted gateway, honest disclosure (T1).** The gateway authenticates users, stores API keys in its vault, proxies model requests, and hosts each account's shared file system and last session requests. Whoever operates a gateway can read data stored on it. Protection comes from sealed accounts (S6), TLS in transit (T2), encryption at rest for vault secrets (T3), and self-hosting (E6).
- **Authenticated nodes and sockets (T2, T5).** Each node enrolls into an account with a revocable credential, and new enrollments are surfaced on the user's other nodes. Listening sockets bind to loopback by default and require authentication (except a minimal liveness health probe and rate-limited sign-in endpoints).
- **Vault-only API keys (T3).** Provider API keys are stored encrypted at rest inside the gateway's vault, can be used by the model proxy, and can never be read back through any interface. Keys never reach nodes, logs, or crash reports.
- **Untrusted inputs and policy gates (T6, T7, T9).** Network frames, packs, files, tool outputs, and model output are validated with size limits. Tool and web outputs are marked as untrusted data so they cannot override system instructions. Actions touching the physical world, spending money, contacting others, or deleting data pass policy checks outside the model. Default logs omit conversation text, memory content, audio, and secrets.

## Components and tech stack

### Shared core (Rust)

| Crate | Responsibility |
|---|---|
| `nl-proto` | Protobuf message types (`no_std` capable so ESP32 firmware shares them) |
| `nl-transport` | Authenticated node/gateway transport and optional direct-route helpers |
| `nl-assets` | Avatar pack and Live2D runtime file rules and validation (shared security boundary) |
| `nl-node` | Harness runtime: turn loop, session JSONL, tools/MCP client, memory access, forks, compaction, remote capability hosting |

Every client links the same core crates so protocol handling, validation, and harness logic stay identical across platforms.

### Gateway (`nl-gateway`)

- Single Rust binary (`axum`) backed by **PostgreSQL** and **Redis** (its only required external services, E4).
- Responsibilities: user accounts and node enrollment, the encrypted key vault and model/speech proxy (with usage limits), the account's shared file system (memory and read-only compacts), notice fan-out, capability registry, node traffic relaying, and mobile push (APNs / FCM).
- Exposes a user site (sign-in, account, devices, usage) and an admin site (keys, accounts, limits) on separate ports, sharing design tokens and components with the desktop UI.

### Desktop app (`apps/desktop`)

A Tauri 2 application with a React + TypeScript frontend and a Rust backend embedding the harness:

| Part | Responsibility |
|---|---|
| Main window | Sessions (shared and device), memory, character/avatars, tools, devices, usage, settings |
| Desktop pet window | Transparent, frameless, always-on-top window showing the character with cues, right-click menu, dragging, and click-through |
| Embedded harness | Runs the local node in the Tauri backend process; tray and autostart use official Tauri plugins |

Closing the main window hides it while the pet is visible; quitting exits both. Tauri was chosen over Flutter desktop because both windows share the web-based `web/stage` renderer without webview z-order limitations, the Rust core lives in the same process without FFI overhead, and multi-window transparency, tray, autostart, and updater support are first-party.

### Mobile app (`apps/client`)

- Flutter (Android and iOS), embedding the Rust harness core via `flutter_rust_bridge` v2.
- Runs the same harness core as other nodes (P2, P6); when OS background limits suspend the app, the phone offloads long-running tasks to remote nodes (S8) and receives proactive messages via gateway push notifications (APNs / FCM).
- Shares the design tokens from `design/tokens.json` and embeds `web/stage` for avatar rendering.

### Cloud / headless node (`nl-node`)

- The same `nl-node` binary running headless on a server or container (`docker/`), offering always-on compute, MCP toolsets, and remote task execution for phones and microcontrollers.
- Extensions connect as external MCP servers (separate processes or remote services, T8)—never in-process plugins or WASM modules.

### IoT node (`firmware/esp32`)

- Target hardware: ESP32-S3 (with PSRAM for audio).
- Firmware: Rust + `esp-idf-svc`, calling ESP-SR / ESP-ADF for wake-word detection and audio I/O.
- Runs the same `no_std`/bounded-memory harness core (P2, P6): handles local wake word, sensors, actuators, and audio streaming while calling the gateway for model inference and speech services and borrowing heavier tools or tasks from remote nodes (S8).
- Connects to the gateway over authenticated TLS (with local-network direct routes as an optional later optimization). Firmware accepts only signed images with rollback support (T8) and maintains backward-compatible sign-in and update paths (P5).

## Connectivity

Nodes communicate through the gateway first (S8). Every node maintains an authenticated, encrypted connection to the gateway, which handles capability discovery, notices, remote tool calls, and relaying across NATs without extra setup.

Direct node-to-node routes (such as LAN discovery or QUIC/WebRTC hole punching via candidates like `iroh` or `str0m`/`webrtc-rs`) are an optional optimization added in a later stage to reduce latency for local audio or large transfers. When direct routes are unavailable or disabled, traffic falls back transparently to the gateway.

## Avatars and asset packs

Character rendering is handled by `web/stage`, shared by the desktop pet window, desktop main window, and (later) the mobile app via WebView. The built-in default avatar is a ball drawn by each client; NL ships no third-party character art or voices.

The desktop pet offers two user-selectable modes:

- **Light mode:** shows the built-in ball or a user-installed avatar pack's **code** rendition (a sandboxed HTML/JS/CSS/WASM page that listens to semantic cues; preferred when present) or **image** rendition.
- **Live2D mode:** shows an avatar pack's Live2D model. If the selected avatar cannot be displayed in Live2D mode, the pet falls back to its light rendition and then to the built-in ball.

An **avatar pack** is a folder containing an `avatar.json` manifest and the assets it references, following the format published with the `nl-avatar` agent skill ([skills/nl-avatar/references/format.md](../skills/nl-avatar/references/format.md); user guide in [docs/avatars.md](avatars.md)). Each rule has a single source of truth:

| Rule | Implementation | Consumers |
|---|---|---|
| File rules: allowed extensions, file count, and size limits | `skills/nl-avatar/scripts/lib/rules.json` | Skill checker and `nl-assets` (the app's security boundary) |
| Manifest rules: schema, cue mappings, referenced files, Live2D names | `skills/nl-avatar/scripts/lib/format.ts` | Skill checker, desktop avatar list, `web/stage` |

- **Data and sandbox boundaries (T8).** Image and Live2D renditions are pure data; the desktop `nlavatar` URI scheme serves only files that pass `nl-assets` rules and never follows links outside the pack folder. A **code** rendition runs inside a four-part sandbox: an iframe with `sandbox="allow-scripts"` (opaque origin), a per-file `pack_policy` CSP restricting loads to the pack itself, window-level `frame-src`/`script-src` CSP, and an init script removing WebRTC constructors in opaque-origin frames. One known platform gap remains documented in [docs/avatars.md](avatars.md): on WebView2, a blocked frame navigation still resolves DNS and opens a TCP connection before being aborted, so users should install code avatars only from trusted sources.
- **Attribution.** `avatar.json` records author, license, and source, displayed as-is in the UI.
- **Live2D runtime is never in the repository and never shipped by NL.** Cubism Core and Cubism Web Framework remain outside the repository. Users install the runtime themselves into the `live2d-runtime` folder beside their avatars folder (or via the `nl-avatar` skill), and every build loads it when present. Development builds may also point `NL_DEV_LIVE2D_RUNTIME` and `NL_DEV_AVATARS` at local folders.
- **Character packs (later stage).** Full character packs combine persona, voice settings, and an avatar, validated by `nl-assets` and synced across an account's nodes through the gateway.

## Testing strategy

Untested code does not land. Every part has automated checks that run without hardware or paid API keys (E1, E2):

| Part | Strategy |
|---|---|
| Shared core, node, gateway | `cargo test --workspace` with deterministic fakes for models, clocks, gateway, and remote nodes; disposable PostgreSQL/Redis for gateway integration tests; JSONL session replay tests (E3) |
| Firmware (`firmware/esp32`) | Host unit tests for core logic; CI release build for ESP32-S3; hardware-only behavior explicitly noted in PRs |
| Mobile (`apps/client`) | Headless `flutter analyze`, widget tests, and golden tests; CI builds Android APK and compiles iOS |
| Desktop (`apps/desktop`) & web (`web/`) | `pnpm -r run typecheck`, `test` (Vitest / Testing Library), `build`, and `cargo test`; CI builds installers on Linux, Windows, and macOS; window transparency, dragging, and click-through verified manually per OS |
| Protocol (`proto/`) | `buf lint`, `buf format`, and `buf breaking` in CI |

## Repository layout

See [README.md](../README.md#repository-layout) for the directory map and development commands.

## Open spikes

Decisions deferred to dedicated time-boxed spikes before the stages that need them:

- **Trust design:** sign-in, node enrollment, revocable credentials, vault encryption, and account sealing (before Stage 2).
- **Provider cache:** DeepSeek prefix-cache behavior through the gateway proxy, for forks, and across shared-session device switches (before Stage 3).
- **Mobile toolchain:** agent-driven Flutter + Rust builds for Android and iOS (before Stage 7).
- **Direct transport:** `iroh` vs. WebRTC (`str0m` / `webrtc-rs`) for optional direct node-to-node routes (before Stage 8).
- **Voice latency** and **ESP32 target board selection** (at the start of the voice and device tracks).
