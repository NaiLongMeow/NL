---
name: product-direction
description: Recall before proposing, designing, or prioritizing any feature. Says what NL is for, what wins when goals conflict, what NL deliberately does not do, the words every end uses, and how the character must treat the user.
metadata:
  type: project
  scope: Whole project; product goals, priorities, non-goals, vocabulary, and product rules
  status: active
  last_verified: 2026-12-07
---

NL gives one user one AI character that lives on all of their devices (a desktop pet, a phone, small ESP32 gadgets) as one companion with one memory. The same harness runs on every device that can hold one, and a device that is short of something borrows it from another; a microcontroller runs the agent loop and keeps its harness at the gateway (user, 2026-12-06). The rules that keep the system sound are in [[architecture-invariants]], the way sessions and memory work across devices is in [[distributed-design]], and the order of work is in [the roadmap](../plan/roadmap.md).

## What makes NL different

Work that strengthens these comes first. Work that serves none of them needs a reason.

1. **One character, everywhere at once.** The same character with the same memory on whichever device the user turns to, in several places at the same time if they like, and a conversation that can be carried on from another device.
2. **Embodiment in cheap hardware.** An ESP32 can be the character's ears, voice, face, and hands; it runs the agent loop, and its sessions and harness are at the gateway (user, 2026-12-06).
3. **Your data, your gateway.** Accounts are sealed from each other, the user can see, export, and delete everything, and the whole system, the gateway included, can be self-hosted.
4. **Open contracts.** Any end can be replaced or rewritten, including by someone else's code in another language.
5. **No threshold, no ceiling.** *(user, 2026-12-07)* Anyone can use NL without learning its settings, because the character can make them for the user, and a geek can extend and customize it as deeply as they like, down to their own shells, presets, templates, toolsets, and avatars.

## Priorities when goals conflict

Earlier wins.

1. The companion experience: continuity, memory, quick reactions, a consistent personality.
2. The user's ownership of their data: sealed accounts, export, deletion, self-hosting.
3. Working on modest hardware and ordinary networks: an ESP32-S3, a small rented server, home NAT.
4. Replaceable parts over shortcuts between parts.
5. Toolchains an agent can drive from a command line ([[tech-choice-criteria]]).

Generality, feature count, and peak capability come after all five.

## Non-goals

Do not build these, even when a task seems to invite it. Lifting one is a decision for the user.

- A general coding agent or general chat client. Harness mechanics learned from coding agents are welcome; their product scope is not. *(user, 2026-12-07)* A coding agent is one of the built-in presets: the same design, with its own tools and a prompt tuned for coding, and NL builds no coding product around it (the agent's reading, which the user confirmed; [0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), section 2). *(user, 2026-12-07)* NL leans to companionship and is all-round at work and coding too, so a mechanic that suits only a coding agent, such as a meter appended to the context after every turn, does not fit it; the character asks a tool for such figures instead ([0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), section 5.4).
- A smart-home hub. NL's own devices are the character's senses and hands. Other people's devices arrive through tools (MCP, Home Assistant), never through NL-specific drivers.
- Running language models on microcontrollers, and training or hosting models. The model does not run on an ESP32, and neither does the harness above the loop: the device runs the loop and borrows the rest from the gateway (user, 2026-12-06).
- Several users in one account. One account is one user, with one memory. *(user, 2026-12-07)* Several characters are no longer excluded: presets give sessions personas of their own, the account keeps its one memory, and each preset chooses whether its sessions read and write it (the agent's reading, which the user confirmed; [0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), section 2).
- Synchronizing transcripts or merging divergent histories. A session's JSONL stays on its node; continuity comes from memory and compacts.
- Hiding data from the gateway. The gateway is trusted; end-to-end encryption against it is not a requirement.
- A whole interactive session hosted on a remote node. Remote tool calls and tasks are enough. A shared session runs on the device the user is at, with only its record at the gateway (user, 2026-11-30), so it is not this.
- Operator features for a public service: billing, content-moderation tooling, growth mechanics. One gateway serves many accounts, and every user needs a gateway to sign in to. Whoever deploys a gateway runs it and carries its duties (see "Legal context"); the project ships the software.
- A marketplace or registry for characters, skills, or plugins, until a security model for third-party content exists.
- Mesh routing, in which one node forwards traffic for another.
- Supporting every board, provider, or avatar format. One reference path that works beats five that half work. *(user, 2026-12-07)* Nor do NL's ends read other apps' formats, such as other role-play apps' character cards: an agent converts them into NL's own formats, with the skill that teaches each format ("有agent存在就是最大的兼容", the agents themselves are the widest compatibility).
- Streaming or VTuber production tooling.

## Vocabulary

Use these words with these meanings in contracts, code, and docs. Do not coin synonyms for them.

| Term | Meaning | zh-CN in human docs |
|---|---|---|
| Account | One user, with one memory and the presets their sessions start from (until 2026-12-07, one user and one character); sealed from every other account | 账号 |
| Node | A running NL end signed in to an account: the desktop app, a server, a phone, an ESP32. Every node runs the agent loop; a microcontroller keeps its harness at the gateway (user, 2026-12-06) | 节点 |
| Harness | The agent runtime on every node: the turn loop, tools, forks, compaction | harness |
| Gateway | The central, trusted service every node signs in to: login, the vault and model proxy, the shared file system, notices, the capability registry, relaying | 网关 |
| Session | One conversation of the character on one node, recorded there as JSONL. Several can run at once. Short-lived: an idle session compacts and archives itself | 会话 |
| Shared session, device session | The two kinds of session (user, 2026-11-18). A shared session belongs to the account: every device can open it, it runs on the device the user is using, and its record is kept at the gateway (user, 2026-11-30). A device session belongs to one device, runs there, and uses its tools ([[distributed-design]]) | 共享会话、设备会话 |
| Dispatch | Handing tasks from one session to other sessions that accept tasks, or to new ones; a dispatched task outlives the session that dispatched it. `remote_agent` is the tool that gives out tasks (user, 2026-12-07) | 分派 |
| Turn | One exchange: user input, then the character's working text, tool calls, messages, and cues | 轮次 |
| Message | What the character sends the user with the message tool: the only output shown as a bubble, spoken aloud, shown by the pet, or pushed as a notification (M5) | 消息 |
| Question | What the character asks with the question tool: the question, options to pick, and room for the user's own words; the turn waits for the answer (user, 2026-11-19) | 提问 |
| Working text | What the model writes outside tool calls. It stays in the history and is shown only in a conversation's full view | 过程正文 |
| Shared file system | The account's files that every node sees: memory, and a read-only folder of compacts | 共享文件系统 |
| Memory | What the character knows durably, kept as files in the shared file system | 记忆 |
| Notice | A message the harness appends to a running session: urgent memory from elsewhere, a digest, a fork's result. It is not typed by the user and not shown as a notification | 提示消息 |
| Fork | A side run that reuses a session's whole prompt and adds one instruction | 分叉（fork） |
| Checkpoint | The point after a step of a session's loop, where its prompt is complete; a session can be rewound to any of them (user, 2026-11-19) | 检查点 |
| Rewind | Returning a session to an earlier checkpoint. The record keeps everything after it, and what tools did is not undone | 回退 |
| Branch | A new session that the user starts with a copy of another session's conversation; unlike a fork, it goes on as a session of its own | 分支 |
| Compact | A summary that stands in for a conversation: made at the context limit and at close, and the thing another node carries on from | 压缩（compact） |
| Capability | Something a node declares it can do for others | 能力 |
| Toolset | A named group of related tools in NL's toolset format; an MCP server used directly counts as one. The model finds tools with tool_search and calls them through tool_use (M6). Every tool and toolset can be switched on and off, and the character can flip the switches (user, 2026-12-07) | 工具集 |
| Built-in agent | A built-in kind of sub-agent with its own instructions, such as the tool search agent (the tool finder until 2026-12-07). Called "preset agent" until 2026-12-07, when 预设 came to mean presets and the user renamed it | 内置 agent |
| Sub-agent | A session the character starts for one bounded task, which works for its caller in a context of its own and returns its result to it, unlike a dispatched task, which belongs to the session that runs it; it shows under its preset's display, or as `Agent(<task description>)`, may nest, keeps its own JSONL, and may run on another node, through that node's own sub-agent tool, while `remote_agent`, one resident tool, gives a task to a session there (user, 2026-12-07) | 子代理 |
| Preset | What a session starts from: its instructions (a persona, a job, or both), its tool switches, and its looks. The user picks a default, which New session uses. The built-in default is the user's own character, named 大肥鱼 until the user names it (user, 2026-12-07) | 预设 |
| Shell tool | The core tool `shell`, which runs a command in the shell its argument picks among those the device offers: Git Bash, the system bash, zsh, `pwsh`, the user's own, Python included, or the built-in shell. The UI shows each shell by its display, such as `Bash` (user, 2026-12-07) | shell 工具 |
| Built-in shell | NL's own bash-compatible shell, brush, on every device, in which the harness's tools are commands named `n_` and the tool's name (`n_read`, `n_tool_search`); the fallback where there is no bash, and the shell Minimal works through (user, 2026-12-07) | 内置 shell |
| Template | A questionnaire whose answers build a preset through logic, which may be complex, written in Jinja; templates and presets are shared as files in standard formats (user, 2026-12-07) | 模板 |
| Ledger | The account's archive of every message and answer the user really sent, numbered, signed on the device that took it, and kept at the gateway in a log every device checks; the only record of what the user said (user, 2026-12-07; the name is the agent's) | 原话账本 |
| Evidence | Entries of the ledger that the character cites for a high-risk call, which the automatic review checks (T7, user 2026-12-07) | 依据 |
| Context surgery | The character editing a copy of its context and reloading it, with a note the reload must carry (user, 2026-12-07) | 上下文手术 |
| Remote tool call | Using a tool that lives on another node; short, answered at once | 远程工具调用 |
| Task | Work dispatched to a session, on this node or a remote one, which runs it as its own and reports the result. *(2026-12-07)* The word has two more uses, as in Claude Code: an item of the task list that the `tasks` toolset keeps, and a background task (a command, sub-agent, or monitor running in the background); say which | 任务 |
| Cue | A renderer-independent expression signal: an emotion, listening, thinking, speaking, a gesture | 表现提示 |
| Avatar | What the character looks like on a screen: the built-in ball, or an avatar pack the user added | 形象 |
| Avatar pack | A folder with `avatar.json` and the files it names (images, a Live2D model, or a page with scripts that runs sandboxed) that maps cues to art, in the format published with the `nl-avatar` skill | 形象包 |
| Character pack | Data that defines a character: persona, voice settings, and an avatar. The agent proposes that presets take its place ([0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), 6.6) | 角色包 |
| Vault | Where API keys live, inside the gateway | 密钥库 |

## Product rules

These describe how the character treats the user, whatever the implementation. Treat them as acceptance criteria.

1. **One character, one memory.** Every node and every session is the same character with the same memory. Sessions may run side by side, and a conversation can be carried on from another node. *(user, 2026-12-07)* A session started from a preset takes that preset's persona; the memory stays one per account, and each preset chooses whether its sessions read and write it ([0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md)). A preset with no persona, such as Minimal or Coding agent, sets no identity and no restriction on it: who its sessions are follows the memory.
2. **One voice at a time.** When several nodes hear the same utterance, exactly one answers.
3. **Alive, never blocking.** The user gets a visible or audible reaction within about 300 ms and can always interrupt. Slow work (long tools, organizing memory, tasks) runs beside the conversation and reports back.
4. **The user is in charge.** The user has quiet hours, mute, a limit on proactive contact, and a way to see, edit, export, and delete everything the character remembers. Ending a conversation takes effect at once.
5. **Honest and not manipulative.** The product makes clear that the character is an AI, and the character never claims to be human. It never pressures the user to stay, never guilt-trips, and is never tuned for engagement or dependence.
6. **Care in a crisis.** When the user signals self-harm or acute distress, the character responds with care and points to real help. This belongs to the harness's base instructions.
7. **Packs shape personality, not safety.** A character pack, a preset, or a template cannot override rules 4 to 6 or any policy check in [[architecture-invariants]]. Its text is content, not authority, and never counts as the user's word (T11).
8. **An honest microphone.** Audio leaves a device only after a local wake word, a button press, or an explicitly opened session, and the device shows that it is listening.
9. **Licensed content only.** The project is named NL, and its default character is 大肥鱼 (user decision, 2026-11-16): the DeepSeek community's blue-haired whale girl, with whale fins and a large tail. It is fan-made, not DeepSeek's: it grew from 溟月, an original character that the Bilibili creator 上善无形 made with AI image generation, which other fans then reworked with DeepSeek elements, a maid outfit, and a chibi version. *(user, 2026-12-07)* The default character is the user's own: 大肥鱼 is its name until the user names it, at the first run or later. *(user, 2026-11-30)* NL ships no art or voice of 大肥鱼 and seeks no license for it: the default avatar is the ball, users import the looks they want, and the 大肥鱼 Live2D model on the maintainer's computer is for local tests only. Any third-party art that does enter the repository or a pack needs a license that allows redistribution from whoever made it, recorded beside the asset, and what the project ships is suitable for all ages. No other third-party characters, voices, or proprietary runtimes enter the repository ([[avatar-packs]]). Nothing NL ships imitates 奶龙, a commercial cartoon character whose rights holder enforces its copyright.
10. **Two languages from the first screen.** User-facing text is localizable, and English and Simplified Chinese are maintained together. Prompts are a separate matter: they are always English (M1).
11. **No approvals.** *(user, 2026-12-06)* Nothing requires the user's approval to go ahead, and nothing asks the user to review an action for safety: the user's time is never spent on security checks, and a microcontroller's session has nothing to approve either. The character's safety does not rest on approvals but on automatic checks: the policy outside the model (T7), limits, sandboxes (T8), and automatic review, which later stages strengthen. Where a change should be easy to take back, it takes effect at once and offers an undo card ([0004](../../docs/design/0004-timers-monitors-and-routines.md)). Designing any approval or review step that the system requires of the user is forbidden outright. *(user, 2026-12-06, later the same day)* The character may still choose to ask before it acts, with the `ask` tool's confirmation form, when its judgment and what it knows of the user's habits say this user would want to be asked. That is the character's decision, like any question it asks; nothing in the harness or the policy (T7) requires it, waits for it, or turns an answer into a standing permission. Signing in and enrolling a device (T2, [0002](../../docs/design/0002-gateway-trust-and-admin.md)) are how a person proves who they are, not approvals of the character's actions, so they stay (the agent's reading). *(user, 2026-12-07)* The automatic review works on evidence: for some high-risk operations the character cites the user's own words from the ledger (T11), and the review checks that they allow the call; a refused call fails with the reason and asks no one. Answers to questions go into the ledger as well (user, 2026-12-07); the agent proposes that a Confirm answered Go ahead can be cited for the action it asked about, while "Don't ask me about this again" stays about asking ([0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), section 4).

## Legal context

China's Interim Measures for the Administration of Anthropomorphic AI Interaction Services (CAC Order No. 21, in force since 2026-07-15) apply to whoever provides continuing emotional-interaction AI services to the public in China. Among other duties, a provider must make clear that the user is talking to an AI, remind the user after two hours of continuous use, offer an immediate exit, run a minors' mode with guardian functions, intervene on self-harm signals, let users copy and delete their interaction data, and must not design for dependence or emotional manipulation. Other jurisdictions are adopting comparable rules (not checked here).

NL is software, not such a service. Product rules 4 to 6 keep the product on the right side of these duties and give an operator the hooks to meet them. Anyone who runs a gateway for the public is the provider and must check the law in force at that time.

**Why:** The project starts from zero and will be built mostly by agents less capable than the one that planned it. Without a stated purpose, a priority order, and a list of things not to build, each session optimizes for whatever its own task suggests, and the product drifts toward a generic chat client with unrelated features.

**How to apply:** Before proposing or building a feature, check which differentiator it serves and whether it touches a non-goal; if it touches one, stop and ask the user. When two designs both work, choose by the priority order. A feature that breaks a product rule is not done.

**Evidence:** The core purpose in AGENTS.md and the principles in the Chinese docs/architecture.md that was replaced on 2026-12-06 (user decisions, 2026-11-15; see git history). On 2026-11-16 the user said that nothing has been built yet, that they want long-term constraints and direction rather than a detailed technical design, and that cheaper models will do the implementation; the priorities and most product rules were set by the agent in that session under that delegation, and the user may overrule any of them. The same day the user decided, in discussion, the points the vocabulary and non-goals reflect: one account is one user and one character, the gateway is the trusted login system, every node runs the harness, sessions are separate while memory is shared, and continuity comes from memory and compacts. The user also decided that whoever deploys a gateway runs it, that the project's name is NL, and that the default character is 大肥鱼. On 2026-11-18 the user decided that the character reaches the user only through a message tool, which the terms Message and Working text describe, and that tools beyond a fixed core are grouped in toolsets found with tool search, with preset agents such as the tool finder. Later that day, reviewing the first desktop screens, the user decided that sessions are short-lived and archive themselves when idle, come as shared and device sessions, and dispatch tasks to each other (the Session, Shared session, Dispatch, and Task rows). On 2026-11-19 the user added the question tool (the Question row), and later that day checkpoints at every step, rewinding, and branches (the Checkpoint, Rewind, and Branch rows). On 2026-12-07 the user decided tool switches the character can flip, the ledger of the user's own words, evidence for high-risk operations, context surgery, and presets and templates shared in a standard format, with a coding agent and role-play personas among them ("以上全是新功能决策"): the Preset, Template, Ledger, Evidence, and Context surgery rows, the notes on two non-goals and on product rules 1, 7, and 11, and the rename of preset agent to built-in agent follow, and the agent's readings and proposals are in [0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), awaiting approval. Later that day the user confirmed the readings (each preset chooses whether its sessions read and write the memory; the coding agent is the same design with its own tools and a prompt tuned for coding; answers go into the ledger; preset agent becomes built-in agent) and corrected the agent's templates, which had been presets with blanks: a template builds a preset through complex logic from questionnaire answers in several forms of input (the Account, Template, and Built-in agent rows). The user then chose Jinja for that logic and ruled that NL reads no other app's formats, which agents convert instead (the note on supporting every format); kept the ledger at the gateway with checks against anyone in the middle; let switches be locked; approved the evidence review and presets in place of character packs; and decided that the shell comes sandboxed and unsandboxed, the sandboxed one the default on cloud nodes, which can be set to allow only it. Where 大肥鱼 came from, and that DeepSeek has not taken part in creating it: https://m.huxiu.com/article/4901833.html, read 2026-11-18. Legal text: https://www.cac.gov.cn/2026-04/10/c_1777558395078289.htm, read 2026-11-16. Copyright enforcement over 奶龙: court cases reported at http://js.news.cn/20240516/c9f8fb6b11174d4ea8197921dde754f0/c.html and https://www.thepaper.cn/newsDetail_forward_27181619, read 2026-11-16.

**Recheck when:** The user changes the project's purpose or lifts a non-goal, or the legal rules for companion AI change.
