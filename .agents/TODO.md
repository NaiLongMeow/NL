# TODO

Outstanding work. Stages, exit criteria, spikes, and budgets are in [plan/roadmap.md](plan/roadmap.md); the rules every item must respect are in [memory/architecture-invariants.md](memory/architecture-invariants.md). Slices marked `[pattern]` set the example later work copies, so they need the strongest model available or a close review. Each stage's design note produces that stage's slices; only the current and next stage are listed here.

## Waiting for the user

- [ ] The Code of Conduct reporting email stays a placeholder (`[reporting address to be announced]` in CODE_OF_CONDUCT.md, `[举报邮箱待公布]` in CODE_OF_CONDUCT.zh-CN.md) for the long term (user, 2026-11-30); do not ask for it again until the user brings it up.

## Stage 0: Ground

- [ ] Rewrite docs/architecture.md, and the design sections of README.md and README.zh-CN.md, from [memory/distributed-design.md](memory/distributed-design.md) and architecture-invariants. They predate the distributed design and are wrong in many places. Write the new docs/architecture.md in English; a zh-CN translation is optional. What must change:
  - every node runs the harness, the phone included (the docs say the phone runs no agent loop); an ESP32 runs the agent loop and keeps its harness at the gateway (user, 2026-12-06; docs/design/0003);
  - the gateway is trusted and required: it is the login system, holds the keys, calls the models, and stores the shared file system (the docs promise end-to-end encryption that hides conversations from the gateway);
  - sessions are local JSONL; memory and compacts live in the shared file system; describe urgent and normal memory, forks, compacts, and remote capabilities (tools, sub-agents, and environments, user 2026-12-06);
  - nodes reach each other through the gateway first, with direct routes last (the docs put the connection ladder at the centre);
  - drop MQTT and "扩展脚本走 MCP 或 WASM 沙箱" (extensions are MCP servers outside the node process, T8);
  - the avatar section was rewritten on 2026-11-19 for the pet's two modes and avatar packs; it is current and only needs translating.

## Stage 1: Design

- [ ] Upgrade Tauri from 2.12 to 2.13 (tauri 2.13.0, tauri-build and tauri-plugin 2.8.0, wry 0.58, tao 0.38, all released 2026-11-24 to 28; `cargo update -p tauri -p tauri-build -p tauri-plugin -p tauri-plugin-notification -p tauri-utils` resolves). It moves the Linux GTK stack from glib 0.18 to 0.22 and so clears Dependabot alert 1 (GHSA-wrw7-89jp-8q8g, unsound `VariantStrIter` in glib below 0.20). The alert does not reach NL today: glib is a Linux-only dependency of gtk 0.18 and webkit2gtk 2.0, and no crate in Cargo.lock calls `array_iter_str` or `VariantStrIter` (registry sources searched on 2026-11-30). The new wry changes what the code-avatar sandbox and the title bar rest on, so after upgrading rerun the sandbox probe and the title bar script ([avatar-packs](memory/avatar-packs.md), [desktop-app-checks](memory/desktop-app-checks.md)).

- [ ] The remaining main-window screens, following the session screen (apps/desktop/src: the `SessionSource` interface with its scripted fake, typed en and zh-CN catalogs in src/i18n, CSS Modules over the tokens, Testing Library tests). First run, character, memory, tools, devices, and usage exist as demonstrations on scripted props (src/screens, demo.ts, 2026-12-02; Settings > Account > Sign out reopens the first run); each still needs a source interface with a fake, as sessions have, before a later stage wires it. Settings has every item of the design note's screen 9 (2026-12-02); those without behavior yet are kept in src/settings/prefs.ts and gain it in their stages. Still missing from the session screen: streaming from scripted event streams, the gallery page with headless screenshots and accessibility checks in CI (UI design note, section 12).
- [ ] The pet window: the input, bubbles, and the approval card (section 6; cues, avatars including code avatars, double-click play, the pet's and the tray's menus in the menu window, whole-window click-through, the input, the approval card, the activity line, the three sizes, Do not disturb, and start at login through tauri-plugin-autostart are in, 2026-12-02), plus the microphone's items and hue once voice exists; per-pixel click-through. The pet's size, its input, approval card, and start at login were checked only by unit tests: try them by hand in the desktop app. The menu window and tray were built on 2026-12-01 and checked only by unit tests and a launch: open each menu by hand on Windows 11, including on a second screen and with the taskbar on another edge. Verify transparency, dragging, the right-click menu, and double-click play on Windows 10, macOS, and Linux (Windows 11 was checked by hand; on Linux only window creation and bottom-right placement were checked, on Ubuntu 24.04 under Xvfb without a compositor, so transparency could not be judged).
- [ ] The main window's title bar beyond Windows 11, where it was measured and passed the title bar checks (build 26300, 2026-11-19): on Windows 10, untried, DWM is expected to refuse `DWMWA_CAPTION_COLOR`, which leaves the system-caption fallback (src-tauri/src/caption.rs), unseen on any machine so far and blind to "Show accent color on title bars"; on macOS the Overlay style still needs room for the traffic lights and drag regions (`data-tauri-drag-region`), untried without a Mac; on Linux the page's bar sits below the window manager's, unchecked.
- [x] The gateway's user site and admin site as shells, built from the shared components (UI design note, section 8; `web/gateway`, 2026-12-02). Serving them on two ports from the gateway binary is Stage 2 work. The desktop's devices and usage screens still duplicate the sites' and should move into `web/ui` when Stage 2 wires them.
- [ ] Device faces: the cue set on a small screen and on LEDs, shown in `web/stage`.

- [ ] Add to the UI note, then build as shells: the Routines screen (定时任务) with each routine's triggers, runs, and cloud monitors (云监视任务) and their usage; the timers and monitors on a session; and the undo card that a routine or cloud monitor created, changed, or deleted from a conversation shows in place of an approval (0004, approved 2026-12-06).
- [ ] The desktop prototype's Auto archiving (apps/desktop/src/conversation/idleLimit.ts) still archives every idle session 5 minutes before its cache expires; follow 0003 section 4.6 (archive early only when the unmarked tail is above the archiving threshold). Settings > Sessions also needs the archiving threshold (128K by default, a floor of 32K, at most the context length), the context length, and the cache lifetime (3 days by default) (0003 sections 4.6 and 4.7, user 2026-12-06).

## Spikes

- [x] Trust design (sign-in, enrollment, credentials, the vault, sealed accounts): approved by the user on 2026-12-05 with amendments, [docs/design/0002-gateway-trust-and-admin.md](../docs/design/0002-gateway-trust-and-admin.md).
- [ ] Provider cache (how DeepSeek's prefix cache behaves through the proxy, for forks, and across sessions; whether tool-call arguments stream; whether one response can carry several tool calls), before Stage 3.
- [ ] Mobile toolchain (agents building the Flutter iOS and Android toolchains with the Rust core; [client-stack-decision](memory/client-stack-decision.md) depends on it), before Stage 7.
- [ ] Transport (iroh against WebRTC with str0m or webrtc-rs), before Stage 8.
- [ ] Voice latency, at the start of V1.
- [ ] Device harness, at the start of V2, on the board chosen then.

## Later, by stage

- [ ] Stages 3 and 4: settle the open points in [memory/distributed-design.md](memory/distributed-design.md) in those stages' design notes.
- [ ] V2 (device track): generate the device faces' Rust constants from design/tokens.json during the firmware build ([UI design](../docs/design/ui.md), section 11; [generated-files](memory/generated-files.md)).
- [ ] Stage 7 (the phone, deferred by the user on 2026-12-05 until the desktop runs complete with the cloud): the phone screens as shells, starting with one `[pattern]` screen with widget and golden tests; messages that arrive in the background show beside the floating pet when the user turned it on (Android only; iOS has no floating windows) and as system notifications otherwise, on by default with a switch (UI design note, 4.14; the desktop does this in apps/desktop/src/app/background.ts).
- [ ] Stage 7: configure an Android release keystore (release builds are signed with the debug key) and decide how iOS builds are signed and published (CI only checks that iOS compiles).
- [ ] Stage 9, or earlier if users ask: code-sign the Windows and macOS desktop installers and set up the Tauri updater (needs a signing key pair).
