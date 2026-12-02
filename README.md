# NL

English | [简体中文](README.zh-CN.md)

> *But if the while I think on thee, dear friend,*\
> *All losses are restored and sorrows end.*
>
> — William Shakespeare, Sonnet 30

NL (NaiLongMeow) is an open-source, distributed agent harness built for companionship. One character lives across your desk, your phone, and the small devices around your home, an ESP32 on the bookshelf for instance, and remembers you on every one of them. It is programmable, but company and play come first.

**Status:** early days. Great oaks from little acorns grow, and this one is still an acorn: the repository holds project skeletons for every part, CI, and a release pipeline, but nothing is usable yet.

## Design at a glance

> *To strive, to seek, to find, and not to yield.*
>
> — Alfred, Lord Tennyson, "Ulysses"

These decisions are settled, though most are not implemented yet. [docs/architecture.md](docs/architecture.md) gives the full design.

- **One character, every node runs the harness.** Desktop, server, phone, and ESP32 all run the same harness core over one shared protocol, declaring their capabilities so any end can be replaced or rewritten independently. A device that lacks an ability borrows it from another node as a remote tool call or a dispatched task.
- **Distributed execution, central memory.** Sessions run on nodes (device sessions keep append-only JSONL locally; shared sessions keep their JSONL at the gateway and run on whichever device you are using). Durable memory and read-only conversation compacts live in one shared file system per account behind the gateway, so conversations carry over across devices without synchronizing divergent transcripts.
- **Trusted gateway, sealed accounts.** Every node signs in to a gateway that holds API keys in its encrypted vault, proxies model calls, hosts the shared file system, delivers notices, and relays traffic. Accounts are strictly sealed from one another, connections are encrypted in transit, and the entire stack—gateway included—can be self-hosted.
- **Gateway first, direct routes last.** Nodes reach each other through the gateway by default; direct peer-to-peer routes are an optional optimization added later.
- **Avatars as packs, out-of-process tools.** Tools beyond the core run as external MCP servers, never code loaded into the node. Avatars ship as verified packs (images, Live2D models, or sandboxed code pages); Live2D's proprietary runtime never enters this repository and is installed separately by the user.

## Repository layout

> *A place for everything, and everything in its place.*
>
> — English proverb

| Directory | Contents | Technology |
|---|---|---|
| `proto/` | Protocol definitions shared by every part | Protobuf (checked with buf) |
| `crates/nl-proto` | Rust types for the protocol, `no_std` capable | Rust + prost |
| `crates/nl-transport` | Authenticated transport: gateway first, optional direct routes later | Rust |
| `crates/nl-assets` | File rules and checks of avatar packs and the Live2D runtime | Rust |
| `crates/nl-node` | Harness runtime (shared by the desktop app, cloud node, and other ends) | Rust + axum |
| `crates/nl-gateway` | Trusted gateway: sign-in, key vault, model proxy, shared FS, notices, relay | Rust + axum |
| `apps/desktop` | Desktop app: main window and desktop pet window | Tauri 2 (React + TypeScript, Rust) |
| `apps/client` | Mobile app (Android, iOS) | Flutter |
| `web/stage` | Avatar renderer: light (images and sandboxed code) and Live2D, shared by desktop and mobile | TypeScript + Vite |
| `skills/nl-avatar` | Agent skill that turns art into an avatar pack, with the pack format and its checker ([avatars](docs/avatars.md)) | TypeScript (Node) |
| `web/ui` | React components shared by the desktop windows and the gateway's sites | React + TypeScript |
| `web/gateway` | The gateway's user site and admin site, embedded in the gateway | React + TypeScript + Vite |
| `web/tokens` | Design tokens for the web code, and the generator that writes every platform's copy during the build | TypeScript |
| `design/` | The design tokens: the one source of colors, type, spacing, and motion for every UI | JSON (W3C design tokens) |
| `firmware/esp32` | ESP32-S3 firmware | Rust + ESP-IDF |
| `docker/` | Container images for the node and gateway | distroless |
| `tooling/` | Scripts such as the version check | Bash |

## Development setup

> *Dimidium facti qui coepit habet.* He who has begun is half done.
>
> — Horace, *Epistles* I.2

| Part | Requirements | Common commands (in that directory) |
|---|---|---|
| Rust workspace | rustup (the version in `rust-toolchain.toml` installs automatically); on Linux also `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libxdo-dev`, `libssl-dev` | `cargo test --workspace`, `cargo clippy --workspace --all-targets` |
| Flutter client | Flutter (version in `environment.flutter` of `apps/client/pubspec.yaml`); Node.js 24 to generate the design tokens | `node web/tokens/src/cli.ts` at the repository root after cloning and after `design/tokens.json` changes (no `pnpm install` needed); then `flutter test`, `flutter run` |
| Web packages (tokens, stage, desktop UI) | Node.js 24, pnpm (version in the root `package.json`) | `pnpm install`, `pnpm -r run test` at the repository root; the scripts generate the design tokens themselves |
| Desktop app | The Rust and web setups above; WebView2 on Windows (included in Windows 10/11) | `pnpm tauri dev`, `pnpm tauri build` in `apps/desktop` |
| Firmware | `cargo install espup ldproxy espflash`, then `espup install --targets esp32s3` | `cargo build --release`, `cargo run --release` (flashes the board and opens the serial monitor) |

Notes on the desktop app, whose development builds read these variables (release builds ignore them):

- `NL_DEV_BROWSER_KEYS=1` keeps the webview's reload (F5), developer tools (F12), and context menu, which every build turns off otherwise.
- `NL_DEV_AVATARS` adds avatar folders, separated like `PATH`, to the installed ones ([avatars](docs/avatars.md)).
- `NL_DEV_LIVE2D_RUNTIME` points at a folder with a Live2D Cubism runtime, in place of the one users install (NL does not ship it).

Notes on building the firmware:

- `espup install` queries the GitHub API and is easily rate-limited when anonymous; if that happens, set `GITHUB_TOKEN` and retry (for example `GITHUB_TOKEN=$(gh auth token) espup install --targets esp32s3`).
- espup generates `export-esp.ps1` (Windows) or `export-esp.sh`; run it in every new terminal to set `LIBCLANG_PATH` and the Xtensa toolchain paths.
- The first build downloads ESP-IDF and its tools (about 6 GB) into `firmware/esp32/.embuild/`; if the network drops, building again resumes the download.
- On Windows, ESP-IDF needs a very short output path: set `CARGO_TARGET_DIR` to a short path (for example `C:\e32`) and `CARGO_WORKSPACE_DIR` to the absolute path of `firmware/esp32`, or build in WSL2 instead.

## Contributing

> *No man is an island, entire of itself; every man is a piece of the continent, a part of the main.*
>
> — John Donne, *Devotions upon Emergent Occasions*, Meditation XVII

Every change reaches `main` through a pull request and becomes, in Donne's words, a part of the main. Please read the [contributing guide](CONTRIBUTING.md) before sending one, and follow the [Code of Conduct](CODE_OF_CONDUCT.md) wherever the community meets. Report security vulnerabilities privately as described in the [security policy](SECURITY.md), never in public issues.

## Releasing

> *Ripeness is all.*
>
> — William Shakespeare, *King Lear*

A release goes out when it is ripe: the versions agree and CI is green. The rest is automated.

1. In one pull request, change the version in all of these files to the same new version (`tooling/check-version.sh` checks that they match):
   - `Cargo.toml` (`[workspace.package]`)
   - `firmware/esp32/Cargo.toml`
   - `web/stage/package.json`
   - `apps/desktop/package.json` (`tauri.conf.json` reads its version from here)
   - `apps/client/pubspec.yaml` (also increment the build number after `+`)
2. After merging, tag `main` and push the tag, for example `git tag v0.2.0 && git push origin v0.2.0`. Pre-releases use the `-alpha.N`, `-beta.N`, or `-rc.N` suffix.
3. The release workflow then builds and publishes:
   - desktop installers: Windows (MSI and NSIS installer), macOS (DMG for arm64 and x86_64), Linux (deb, rpm, and AppImage for x86_64; deb and rpm for arm64);
   - the Android app as per-architecture APKs, an AAB, and debug symbols;
   - node and gateway binaries (Linux x86_64 / arm64, Windows, macOS arm64 / x86_64) for self-hosting without containers;
   - the ESP32-S3 firmware image (flash it at offset 0);
   - multi-architecture images `ghcr.io/nailongmeow/nl-node` and `nl-gateway` (only stable releases update `latest`);
   - a `SHA256SUMS` checksum file, build provenance attestations, and release notes generated from Conventional Commits.

To check that a downloaded file was built by this repository's release workflow, run `gh attestation verify <file> -R NaiLongMeow/NL`.

Signing is not set up yet: Android release builds are signed with the debug key, the Windows and macOS installers are not code-signed (on macOS, allow the app manually under Privacy & Security), and iOS is only compiled in CI, not published.

## License

> *He who receives an idea from me, receives instruction himself without lessening mine; as he who lights his taper at mine, receives light without darkening me.*
>
> — Thomas Jefferson, letter to Isaac McPherson, 1813

NL is released under the [Apache License 2.0](LICENSE). Unless you state otherwise, your contributions are licensed under Apache-2.0 as well; see the [contributing guide](CONTRIBUTING.md#license).
