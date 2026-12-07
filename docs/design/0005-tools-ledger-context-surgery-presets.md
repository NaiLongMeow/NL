# Tool switches, the ledger, context surgery, and presets

**Status: approved by the user on 2026-12-07, item by item (section 1), except the built-in presets (6.2), which are under discussion, the agent's design of the `shell` tool and the built-in shell (3.5 to 3.7), and the details still marked *proposal*.** Section 1 records what the user decided that day, in the order the user gave it, and what the user confirmed, corrected, and approved later the same day. Everything after it is the agent's design, and the choices the user did not make are marked *proposal*. Section 2 lists the rules and non-goals the decisions touch, with the agent's reading of each; the user confirmed the readings marked so. The records that state those rules ([architecture-invariants](../../.agents/memory/architecture-invariants.md), [product-direction](../../.agents/memory/product-direction.md), [tool-system](../../.agents/memory/tool-system.md), [distributed-design](../../.agents/memory/distributed-design.md)) carry the decisions and point here for the rest.

## 1. What the user decided

*(user, 2026-12-07: "以上全是新功能决策", all of these are decisions on new features)*

1. **Tools.** The tool system becomes attachable from outside and configurable, every tool can be switched on and off, and the character can operate the switches.
2. **A record of the user's own words.** Every message the user really sent, which is not every block with the user role, is archived in one place under a number, with a globally unique id like a UUID, and may be protected against tampering with blockchain-like cryptography, because these are the user's own words and carry permission and authority. They are recorded only when the user sends them: the user messages in a JSONL cannot be relied on, since a text file can be edited at will. The user asked for a fitting name.
3. **Evidence for high-risk operations.** Some high-risk operations require traceable context as their reason, and an automatic review checks it. If the user once said "I allow you to pay from the wallet up to $500 at a time, at most $5000 a month", the character can cite that message and the context around it as evidence and pass the review.
4. **Context surgery (上下文手术).** The character may change its context by editing the JSONL. For safety it edits a copy and then hot-reloads it with a dedicated tool. After the reload, a message saying that the context was changed is added automatically, with a note that the call to the reload tool must supply, such as "The context held poisoned information that led to danger, so I changed it; carry on", normally in English.
5. **A cache check.** A tool estimates how much of the provider's cache an edited context will still hit. Without a real request it can only infer roughly, from the unchanged part and the recorded cache lifetime; what really happens is hard to predict.
6. **Presets (预设).** The user can choose a default preset. A session can be started from any preset when it is created, and New session uses the default one. A preset sets the system prompt and the tools (bash off, for instance) and can change toolsets (the browser toolset off, the remote browser toolset on). Several are built in: an ordinary default, a minimal one, a coding agent, and others.
7. **Templates (模板).** A template has a fixed form with parameters, which the user fills in to make a new preset. Templates can be imported, in a standard format that makes them easy for the community to write and share. A role-play template, for example, opens with basic role-play guidance, has very few tools and no toolsets (a role-play may turn every tool and toolset off), and asks for a persona of several lines, such as a catgirl named 曼波哈基米 who ends her sentences with 喵, loves kaomoji, and, being bad at programming, says C-- for C++, Jvav for Java, and 猫娘体 for 智能体.
8. **Sharing.** Templates and whole presets can both be imported and shared, both in standard formats. A preset can set the pet's model, Live2D and others, with several to choose from: a catgirl in different outfits, a Christmas special, a Spring Festival special. Many more features can go into the preset format.

Later the same day the user answered the questions of section 2, corrected the templates and the Minimal preset, approved most of the proposals, and decided more *(user, 2026-12-07)*:

9. Each preset chooses whether its sessions read and write the memory.
10. The coding agent is the same design: a preset with its own tools and a prompt tuned for coding.
11. Answers to questions go into the ledger.
12. "Preset agent" is renamed "built-in agent" (内置 agent).
13. A template is not a preset with blanks: it builds a preset through complex logic from what the user answers, as in a questionnaire, with several forms of input, and it needs careful thought (6.3).
14. A template's logic is written in Jinja (6.3.2).
15. NL reads no other app's formats and keeps no compatibility with them: an agent converts other formats into NL's own, because "有agent存在就是最大的兼容", the agents themselves are the widest compatibility (6.4).
16. A switch can be locked (3.2).
17. The ledger is kept at the gateway, with a verification mechanism secure enough that no one in the middle can replace the user's messages (4.4).
18. The proposals the agent then listed are approved: the evidence review (4.7), presets in place of character packs (6.6), Draft it, Try it, filling a template in conversation (6.3.4), and template versions and detaching (6.3.5).
19. The shell comes in two versions, sandboxed and unsandboxed, as a setting. A cloud node has the sandboxed one by default, and a node can be set to allow only the sandboxed one, a security policy that protects the server (3.4).
20. The built-in presets are to be discussed (6.2).
21. Minimal means fewer tools, not fewer abilities: research finds that a minimal agent with only bash does better, because today's strong models are very capable (3.5).
22. A new kind of bash for Minimal maps some of the harness's tools to commands. They are not real programs, but they work exactly like command-line tools, with `--help`, and a `help` command shows how the shell is used. `tool_search` is among them, and scripts run with `sh` can use them too (3.5).
23. The built-in default preset is named 大肥鱼, and the user can rename it, or name it at the start: it is the user's own character (6.2).
24. Coding agent keeps its tools as definitions, on the model of Claude Code's (6.2).
25. Who the sessions of Minimal and Coding agent are follows the memory, and their presets set no restriction on it: "按照记忆要求，不做预设限制" (6.2).
26. The NL shell's commands have one entry, `n`, as in `n tool_search` (3.5).
27. `n` is a pure mapping that does not really exist, and bash must still be able to run it. The NL shell is the computer's own bash: Git Bash on Windows, the system bash on Linux and macOS (3.5).
28. The NL shell has to work across nodes and on phones, and a key that changes in real time, injected through environment variables, verifies each call so that it matches the current session exactly (3.6).
29. `help` becomes `n help` (3.5).
30. Advanced backoff; the built-in brush as the fallback where there is no bash; and a setting for which shell to use, such as Git Bash or the built-in brush (3.6, 3.7).
31. The `n` on the path is too much trouble. The tool is renamed `shell`, an argument chooses which shell runs a command, and the built-in shell maps the tools to commands, so no `n` prefix is needed; items 26, 27, and 29 lapse with `n` (3.5, 3.6).
32. The user chooses which shells a device offers. By default NL detects Git Bash, the system bash, and others such as zsh, and on Windows PowerShell 7, under the name `pwsh`, off by default (3.7).
33. The user can add any program as a shell, even Python, with its location and a description, which goes to the character in the tool's usage. One added during a session is announced by an appended message about the tool's updated argument, so that the cache still hits. The shells are a setting, which the character can make for the user, as it can make settings in general: NL is meant to be usable with no threshold, yet extensible and customizable for the most hardcore geek (3.7).
34. `shell` has many more parameters, like Claude Code's Bash (3.5).
35. Each shell has a name, unique and compared without regard to case, and a display for the UI, capitalized, which may repeat because it is only shown: Git Bash and the built-in shell both show as `Bash` (3.7).
36. The built-in shell needs no `use_tool`, since every tool is a command there (3.5). Whether the commands need an `n_` prefix against clashing names, and whether clashes could quietly weaken the agent, is for the agent to think through (section 9).
37. The sandbox is an outside setting, not the character's choice, so `shell` has no parameter to leave it (3.5).
38. A shell without a display shows its name as it is, with no capital added (3.7).
39. The tool commands take the `n_` prefix (3.6).
40. A comparison with and without the prefix, measuring the agent's level on some benchmark, is recorded as work that may come later, perhaps from a contributor; which benchmark is decided then (3.6).
41. The sandboxed and the unsandboxed `shell` differ by one sentence in the tool's usage: the sandboxed one also says that it runs in a sandbox. A switch while a session runs is announced by an appended message (3.4).
42. The character is not barred for good from leaving the sandbox: a privilege-escalation toolset will come later (3.4).
43. Timeouts are freer, as the agent proposed after reading FreeHand: the character sets each command's timeout; a command whose timeout passes, or that is running when the user writes, moves to the background instead of being killed; the call returns what it printed so far, and a notice comes when the command exits (3.5).
44. No meter is appended to the context after every turn, as FreeHand appends one: NL is not a coding agent but leans to companionship, and is all-round at work and coding too, so it cannot have that feature. The character asks the context information tool instead, which shows the context's limit, its current length, the cache hit rate, and the like: one of them, some, or all (5.4).
45. Minimal's prompt describes and prescribes no workflow, and is as simple as it can be (3.5).
46. A tool output cut at the output threshold keeps its beginning and its end (M7).
47. By default a command is killed when its timeout passes, and a parameter can make it move to the background instead, since a command given a timeout is usually meant not to run past it; this changes item 43, whose move to the background when the user writes stands (3.5).
48. No tool's prompt may contain a workflow requirement, so that it does not sway the agent's judgment; the rules on prompts say so (M1).
49. `context_info` is a core tool, and it also shows the tokens of the marked stretches (5.4).
50. The character calls the tool finder directly, saying in words what kind of tool it wants or what problem it has to solve, as in `ToolFinder(浏览器工具)`, `ToolFinder(我需要查看用户的心跳)`, and `ToolFinder(我需要控制无人机起飞并买一瓶饮料给用户喝，并插上吸管)` (3.8).
51. Every tool and toolset has a display, since what a tool is called differs from what the UI shows: the built-in ones come with theirs, and external tools and toolsets need theirs too. A display may be more than a name, since some tools ask for a description only so that it can be shown and some show data of their own: it may be a template with placeholders, like the `%s` of a format string (3.9).
52. `tool_search` stays: it and the tool finder are different kinds of tool. The finder is a sub-agent that thinks less, to finish quickly, and where several models are configured it runs on the one positioned as the fast kind, a flash, haiku, or luna model. Whether the name "finder" is ambiguous is the user's question, open (3.8; section 9).
53. The tool is named `tool_search_agent`, the simplest name; the agent had answered the question by suggesting ToolScout, which the user found worse (3.8).
54. Sub-agents are an important ability, and the core tools lacked them (3.10).
55. The tool that starts a sub-agent is a special tool: a sub-agent shows under its own name, the display of its preset, with its task's description, and the page of its steps is titled with that name. Every preset has a display, and without a preset the default sub-agent runs, shown as `Agent(<task description>)` (3.10, 6.1).
56. `tool_search_agent` is in essence the sub-agent tool with a special preset. It is special in that, like web search, it is used to know at once what tools there are, so it never runs in the background, but several can run at the same time (3.8, 3.10).
57. The agent's design of sub-agents is approved in outline, with `subagent` and `tool_search_agent` among the core tools (3.10).
58. Sub-agents may nest: the UI shows how deep each one is, and nothing forbids nesting (3.10).
59. Every sub-agent has its own JSONL, so that an interruption loses none of its work; losing it wastes what was done, which the user counts as a flaw in Claude Code's design. The JSONL also lets a sub-agent's steps be searched as text (3.10).
60. `subagent` is used within the session. Remote work goes through `remoteagent`, which gives a task to a session on a node it names, an existing session or a new one, and can fork its own context there. A sub-agent can also run on another node; unlike `remoteagent`'s task, that sub-agent stops when its caller's session closes, being a sub-agent, while `remoteagent` is closer to agents cooperating (3.10).
61. Sub-agents are several tools: each node that supports them maps to a sub-agent tool of its own, so a hundred nodes make a hundred tools, and each works as the local `subagent` does: it calls back when its sub-agent is done, and the sub-agent can be stopped by force. `remoteagent` is one tool, whose function is giving out tasks, and a resident one, there even when the account has no other node. Its logic is entirely different: closing the caller's session does not affect the task, which is cooperation between agents (3.10).
62. `stop`, one tool that stops a command in the background or a sub-agent by its id, is a core tool; the user decided after the agent compared Claude Code's and Codex's tools for stopping (3.10).
63. `stop` is the general tool, which stops every kind of background task: the `monitors` toolset's own stop (0004) had been decided wrongly, and a session monitor is stopped with `stop` (3.10).
64. Nothing lists background tasks, as in Claude Code: the character gets a task's id when it starts one and a notice when it ends, so the `monitors` toolset has only `start`. Timers keep `list`, as Claude Code keeps `CronList`. After a rebuild of the context, or a summary that starts a new prefix, the harness appends the background tasks still running, with their ids. The user approved this, the agent's answer when the user asked why a list was needed and whether Claude Code's design is that cumbersome (3.10; 0003, 4.4).
65. The ids are attached at compaction, and should they be left out, a tool can look up the list of background tasks, with how long each has run and the like (3.10).
66. The tool that lists background tasks is not a core tool: the core tools have kept growing, and they must not keep growing. The user asked for the core tools to be summed up again, so that there are not too many (3.10).
67. Its name is `list_background_tasks`; `background_tasks`, the agent's proposal, was not clear enough (3.10).
68. When the core tools were summed up again, `tool_search_agent` stayed a tool of its own, not a preset of `subagent` as the agent suggested, since what it does differs: it cannot run in the background, and it must find the tools needed very fast (3.8).
69. `context_info` moves out of the core tools, into the Context toolset (5.1, 5.4).
70. `shell` is truly the most core tool and must stay: it is a core tool, where the agent had suggested leaving it out of the default preset's core (3.5, 6.2).
71. `switch_tool` will not do. A switch is a configuration item, changed with a tool that modifies configuration, and what the character needs instead is an import tool, which imports a toolset. The tools as designed so far are too messy, with no proper classification or namespaces, and the user asked for a complete summary of them first (3.2).
72. The core tools are the 19 now listed, `remoteagent` among them, and, barring surprises, the number stays: none is added without the user.
73. A tool need not belong to a toolset, as Python's `print` needs no import: `list_background_tasks` is a tool on its own (3.10).
74. The agent's naming scheme is approved, all but a `settings` toolset: configuration is text, and the user asked for more tools that change settings, both for the current session and in the global configuration (3.11). With the scheme, `remoteagent` is `remote_agent`, and `tool_search` gains `import:`, which imports a toolset (3.2, 3.11).
75. The settings tools need `get` and `list`, rather than a set without a value doing the work of get: the `settings` toolset holds `settings__list`, `settings__get`, and `settings__set_session`. The global setting stays out of it: the tool that changes the global configuration is hidden, and only privilege escalation shows it. Editing the configuration file directly works far better than tools, so a tool reloads the configuration file (3.2).
76. The core tools had left out a `skill` tool, which is now the twentieth (3.12).
77. `use_tool` is renamed `tool_use` (3.11).
78. A task series joins the toolsets, the same as Claude Code's (3.12).
79. A new tool, `goal_set`: the agent can set its own goal, and the user can set a goal too (3.12).
80. The goal also needs tools such as clear and edit (3.12).
81. Skills are one standard the whole world shares (3.12). The agent only records the design: the details all come with development.
82. Asked whether editing the configuration file directly takes privilege escalation, the user answered that it does not, since nothing could stop it (3.2).
83. Asked whether a goal keeps the session working, as Codex's does, or only stays in view, the user answered that it keeps working (3.12).
84. Asked whether a tool in no toolset should name its object first, as `tool_search`, `tool_use`, and `goal_set` do, the user renamed `list_background_tasks` `background_tasks_list` (3.10, 3.11).

## 2. What the decisions change

| Rule | What changes |
|---|---|
| Non-goal: several characters in one account | Presets give sessions personas of their own, so one account can have several characters at once. *(user, confirming the agent's reading)* The account keeps one user and one memory, and each preset chooses whether its sessions read and write it (6.1). The non-goal shrinks to several users in one account. |
| Non-goal: a general coding agent | A coding agent is a built-in preset. *(user, confirming the agent's reading)* It is the same design, with its own tools and a prompt tuned for coding, for the development work that remote environments already serve (S8); NL builds no coding product around it, such as editor plugins. |
| Product rule 1 (one character, one memory) | Every session shares the one memory unless its preset keeps out of it, and takes its persona from its preset. |
| Product rule 7 (packs shape personality, not safety) | It covers presets and templates. Their text follows NL's base instructions and cannot remove them, and it is content: never authority, never evidence. |
| Product rule 11 (no approvals) | Unchanged in what it forbids: nothing asks the user. The automatic review it promised now has its shape: evidence from the ledger (section 4). *(user)* Answers to questions go into the ledger, so they can be cited. A Confirm answered Go ahead is evidence for that one action, and "Don't ask me about this again" stays about asking and allows nothing by itself (approved with the evidence review). |
| S2 (the JSONL is only appended to) | Holds. A reload appends the edited conversation as a new path in the JSONL tree and deletes nothing (5.1). |
| M1 (prompts are English) | *(user)* No tool's prompt contains a workflow requirement, so that it does not sway the agent's judgment. The descriptions that gave advice now state the facts behind it: the monitor and routine tools' (0004) and `ask`'s (ui.md 4.13); and `tool_search`'s pointer to the tool search agent went when that agent got a tool of its own (3.8). |
| M2 (the prefix never changes) | Beside a summary and a rewind, a reload is a third way to change what the prompt holds: the prompt keeps everything before the first edited line and goes on from there with the edits and a notice, so only the part after the first edit misses the cache. |
| M6 (the tool list never changes) | A session's core tools are those its preset switches on; `message` and `finish` are always on. *(user)* Minimal works through `shell` and the built-in shell, in which the other tools are commands; with `message` and `finish`, which are always on, `shell` is Minimal's only tool (3.5). Within a session the definitions sent still never change: a switch the character flips takes effect without touching them, and the next new prefix is built from the switches (3.3). *(user)* `remote_agent` names a node: it is the one exception to the rule that no tool takes a node argument, and a core tool, there even when the account has no other node. Sub-agents keep the rule, with a sub-agent tool for each node that supports them (3.10). *(user)* `stop`, the general tool that stops every kind of background task, is a core tool too, and the `monitors` toolset has neither a stop nor a list of its own (0004; 3.10). *(user)* The core tools are these 20, with `skill`, which the user added, and the number stays. `background_tasks_list`, the one tool that lists background tasks, is not one of them but a tool on its own, in no toolset, since a tool need not belong to one (3.10). *(user)* `shell` is a core tool, the most core of all, and `context_info`, now `context__info`, is not (3.5, 5.4). |
| M7 (tool output never fills the context) | *(user)* An output cut at the output threshold keeps its beginning and its end, with the middle left out. |
| S8 (remote capabilities; tasks are dispatched) | *(user)* Sub-agents are an important ability that the core tools lacked. Dispatched tasks had taken their place on 2026-11-18; the agent proposed sub-agents beside them, and the user settled their display, gave each node that supports them a sub-agent tool of its own, and added `remote_agent`, one resident tool that gives a task to a session on a node it names (3.10). |
| T7 (the model proposes, policy decides) | A high-risk call carries evidence from the ledger, which an automatic review checks (section 4). |
| T8 (imported content runs only in a sandbox) | Presets and templates are data. They switch on only what the user installed and add no tool source; a template's logic runs only as 6.3.3 says, and an avatar's code rendition only in its sandbox. |
| New rule T11 | Only the ledger says what the user said (section 4). |
| Vocabulary | New terms: preset, template, ledger, evidence, context surgery, the `shell` tool, the built-in shell. *(user)* "Preset agent" becomes "built-in agent" (内置 agent), since 预设 now names presets. *(user)* The preset takes the character pack's place (6.6). |

Reserved decisions this note asks the user to settle, beside the two non-goals (reserved decision 9), which the user settled by confirming the readings, and the ledger's place at the gateway, which the user chose: presets as new state at the gateway (2); the prompt changes (4); the ledger's keys and checks (1, section 4.4); the formats of the ledger and of presets (3).

## 3. Tools

### 3.1 What the user installs, what a preset starts, what the character switches

Three layers decide whether a session can call a tool:

1. **Installed**, by the user in the Tools screen, for the account and each device, within what each node's own policy lets it offer (T7): the built-in toolsets, NL toolsets, MCP servers (a local command or a URL), and what the user's other devices offer (S8). This is where tools are attached from outside. Each toolset declares its options in its manifest (a name, a type, a default, and whether it is secret), and the Tools screen shows them. A secret option never goes into a preset, a JSONL, or a log; where it is kept is the UI note's open question 7.
2. **Started**, by the session's preset (section 6): which core tools, toolsets, and tools are on when the session starts, and which of those switches are locked.
3. **Switched**, by the character during the session, where a switch is not locked, since a switch is a setting (3.2); and the character imports a toolset with `tool_search`'s `import:` form (3.2).

Every core tool but `message` and `finish`, every toolset, and every tool of a toolset has a switch. `message` and `finish` are how the character speaks and how a turn ends (M5), so they are always on, and switching everything off leaves those two: a role-play with no tools.

### 3.2 `switch_tool`

*(user, 2026-12-07)* Rejected: a switch is a configuration item, changed with a tool that modifies configuration, and the character imports a toolset with an import tool instead (section 1, item 71). *(user, approving the agent's suggestion, since the core tools stay 19)* Importing is a form of `tool_search`: `tool_search("import:timers")` loads every definition of a toolset at once, appended as its result, so that they count as seen (M6) and `tool_use` calls them, and it adds no tool. *(user, later the same day)* The `settings` toolset holds `settings__list` and `settings__get`, since a set without a value should not do the work of get, and `settings__set_session`, which changes a setting for this session only. The global configuration stays out of it: the tool that changes it, `settings__set_global`, is hidden, and only privilege escalation shows it (3.4). Editing the configuration file, which is text, works far better than tools, so `settings__reload` reloads the file. *Proposal:* `settings__list` shows each setting with its value, where the value comes from (the configuration file, the session's preset, or a change for this session), and whether it is locked; `settings__get(setting)` shows one; `settings__set_session(setting, value)` checks the value's type, says when the change takes effect, refuses a locked switch and the settings that limit the character (3.7), and undoes the session's change when the value is `null`. The configuration file explains each setting in comments. *(user, asked whether editing the file takes privilege escalation)* It does not, since nothing could stop it. The tool below was the agent's proposal.

A new core tool, itself switchable: `switch_tool(id, on)` turns a core tool, a toolset, or one tool of a toolset on or off for this session only. It changes neither the preset nor the settings. `tool_search` lists switched-off tools, marked off, so that the character knows what it could turn on.

*(user, 2026-12-07)* A switch can be locked, by a preset or by the user in the Tools screen, and the character cannot change a locked one; the tool says so. Without locks, "bash off" in a preset would only be a starting point the character could undo; with them, a preset can mean it. Unlocked switches are the character's to flip as the work needs.

### 3.3 Switching keeps the cache

The definitions sent with a session's requests stay what they were when its prefix started (M2, M6):

- Toolsets sit behind `tool_search` and `tool_use`, so switching a toolset or one of its tools changes no definition: a switched-off tool drops out of search, and `tool_use` refuses it with the reason.
- A core tool switched off stays in the definitions, and a call to it fails with "switched off". A core tool switched on that is not in the definitions is called through `tool_use`, as a toolset's tools are.
- The next compaction, which starts a new prefix ([0003](0003-modules-entries-and-context-tools.md), sections 4.2 and 4.3), builds the definitions from the switches. A rebuild that drops marked stretches (0003, section 4.4) and a context surgery's reload leave them as they are.

The fixed start (0003, section 4.7) is then shared by the sessions of one preset rather than by every session.

### 3.4 Risk and evidence

- A tool's risk hints come from its manifest, in T7's four kinds: it acts on the physical world, spends money, contacts other people, or deletes data. *Proposal:* a fifth kind, attaching a tool source, since that runs someone's code (T8).
- A call of a tool with a risk hint needs evidence (section 4). The user can turn that off for one tool in the Tools screen, as a standing setting; nothing is asked per call (product rule 11), and the character cannot change it.
- *Proposal:* the tools of a raw MCP server, which has no hints, are classified once, when the server is added, by an automatic pass over their descriptions, and the conversion skill writes real hints. This replaces "unknown risk, so every call asks first", which product rule 11 had already ruled out.
- *(user, 2026-12-07)* The shell comes in two versions, set in the Tools screen: a sandboxed shell, confined to its workspace, to the network destinations the user allows, and away from the app's credentials, and an unsandboxed one. A cloud node has the sandboxed shell by default, and a node can be set to allow only it, a security policy that protects the server: the unsandboxed shell then does not exist on that node, whatever a preset, a switch, or evidence says. Stage 5 builds the sandbox with what agent harnesses already use: the operating system's sandboxing on a desktop and containers on a server (T8). The sandbox is an outside setting, and `shell` has no parameter to leave it (3.5).
- *(user, 2026-12-07)* The two versions' usage differs by one sentence: the sandboxed `shell` also says that its commands run in a sandbox. A switch between them while a session runs is announced by a notice appended to its context, and the next new prefix carries the other usage (M2). *Proposal:* the sentence names what the sandbox confines, the workspace, the network destinations the user allows, and the app's credentials, so that the character recognizes a failure the sandbox causes.
- *(user, 2026-12-07)* The character is not barred for good from leaving the sandbox: a privilege-escalation toolset will come later and be its way out, except on a node that allows only the sandboxed shell. *(user, later the same day)* Escalation also shows `settings__set_global`, the tool that changes the global configuration (3.2).
- *Proposal:* a shell has every kind of risk, since a command can do anything, and evidence for every command would stall development work, so the sandboxed shell needs no evidence, as Claude Code's sandboxed shell runs without prompts, while the unsandboxed one counts as high-risk. On the desktop, too, the sandboxed shell is the one switched on by default, and the unsandboxed one is there to switch on.

### 3.5 The `shell` tool, and Minimal

*(user, 2026-12-07)* Minimal means fewer tools, not fewer abilities. Research finds that a minimal agent with nothing but bash does better, because today's strong models are very capable. Minimal therefore works through a shell in which some of the harness's tools are mapped to commands: they are not real programs, but they work exactly like command-line tools, `--help` included, `tool_search` among them, and scripts run with `sh` can use them too.

Evidence for the first point: [mini-swe-agent](https://mini-swe-agent.com/latest/), by the Princeton and Stanford team behind SWE-bench, has no tool but bash and does not even use the models' tool-calling interface, yet scores above 74% on SWE-bench Verified. Offering tools as code that the model calls from its own programs, loading only the definitions a task needs, is also what Anthropic's [Code execution with MCP](https://www.anthropic.com/engineering/code-execution-with-mcp) (2025-11-04) describes, with one example falling from 150,000 tokens to 2,000.

*(user, 2026-12-07)* A reference the user named: [FreeHand](https://github.com/microsoft/FreeHand) (Microsoft, MIT; paper [arXiv 2612.02442](https://arxiv.org/abs/2612.02442), 2026-12-01), read at commit 608160a. It gives a frontier model one `bash` tool, whose timeout the model sets for each command, from a second to a day, 2 minutes by default; a prompt of about 200 words that says how the runtime works and prescribes nothing; its context as a file in the provider's own format, which the model may edit and which is adopted before the next request; and a meter, one line after every turn with the turn's number, the context's size, the tokens and their cached share, the cost, and the time elapsed. MCP servers are reached from bash, by commands that list a server's tools, show one tool's schema, and call it, so no schema enters the context until the model asks for it. Across five benchmarks and three families of frontier models it outscored each model's own harness in every setting, by 5.1 points on average at 49% lower cost. In its ablations, putting Codex's prompt and 22 tools back into its loop cost 2.5 to 3.8 points and 53 to 68% more money; replacing the editable context and the meter with compaction at 90% of the window kept the score and cost 7 to 19% more; and mini-swe-agent, which also has only bash but a fixed six-step workflow and a 30-second timeout, scored 3.5 points lower at 35% more cost on Terminal-Bench 4. With lower-tier models the order reverses: on Terminal-Bench 4, DeepSeek's own harness scored 28.9% with DeepSeek V4.1 Flash, NL's main model ([deepseek-reference-provider](../../.agents/memory/deepseek-reference-provider.md)), and FreeHand 23.8%, over 5 rounds.

*(user, later the same day)* The tool that runs commands is named `shell`, and an argument chooses which shell runs them. The built-in shell maps the tools to commands, so they need no prefix. A device offers the shells the user chooses: NL detects Git Bash, the system bash, and others such as zsh, and on Windows PowerShell 7, named `pwsh`, which is off by default; brush is built in, the fallback where there is no bash; and the user can add any program as a shell, Python included, with its location and a description for the character. The character can make these settings for the user.

The rest of this section and sections 3.6 and 3.7 are the agent's design, a *proposal* until the user approves it, except what is marked *(user)*.

- **The tool.** *(user, when the core tools were summed up again)* `shell` is truly the most core tool, and a core tool (M6). *(user)* `shell` takes many parameters, as Claude Code's Bash does, which takes `command`, `description`, `timeout`, `run_in_background`, and `dangerouslyDisableSandbox`. *Proposal:* `command`; `description`, a few words on what the command does, which the UI shows; `timeout`, `background_on_timeout`, and `run_in_background`, in the next point; and `shell`, the name of one of the device's shells (3.7). *(user)* Nothing like Claude Code's `dangerouslyDisableSandbox`: the sandbox is an outside setting, not a parameter (3.4). The call returns what the command printed and its exit status. Without `shell` the session's default runs it: the built-in shell, unless the preset or the device's settings name another. As in Claude Code, the working directory carries over from one call to the next in the same shell, from a command that ended while its call waited, and nothing else does. Its usage lists the shells the device offered when the session's prefix was built, each with its description; a shell added later is announced by a notice (3.7). It is a core tool, in place of the shell in the node's built-in toolsets, with a switch like the others, and it runs sandboxed or not as the settings and the node's policy give (3.4), whichever shell it uses.
- **Timeouts** *(user: freer than Claude Code's; killed by default, or moved to the background when the call asks)*. `timeout`, in milliseconds, is how long a command may run, and the character sets it for each command as the work needs. *(user)* When it passes, the command is killed, since a command given a timeout is usually meant not to run past it, and the call returns what it printed and says that the timeout killed it; with `background_on_timeout`, the command moves to the background instead and goes on, and the call returns what it printed so far and the command's id. A message from the user while a call waits moves its command to the background at once, so that the character can answer (product rule 3). `run_in_background` starts a command in the background from the start. A command in the background keeps its output in a file of the session, a notice is appended when it exits, and `stop`, a core tool (3.10), stops it by its id; its shell call, and the call's key, last until then (3.6). The time a tool command waits for the user, as `n_ask` does, counts toward no timeout (3.6). *Proposal:* the name `background_on_timeout`; 2 minutes when the call gives no timeout, and no cap; a command that a message moved to the background keeps its timeout, and is killed when it passes unless the call asked for the background; and one started with `run_in_background` has a timeout only when the call gives one. With timeouts the character sets, and the background when it asks for it, nothing has to be polled and no work is lost to a timeout the character did not choose. In FreeHand's paper (section 5), fixed timeouts cost the other harnesses dearly: mini-swe-agent's 30 seconds interrupted 60% of the Terminal-Bench 4 tasks, and on one task it polled 334 times where FreeHand, which sets each timeout itself, waited up to 24 minutes in one call; and Claude Code's 120-second cutoff, with its reminders, took one task to 298 turns.
- **Minimal's tools** are `message`, `finish`, and `shell`, with the built-in shell as its default. `message` and `finish` stay tools, because a bubble streams from `message`'s arguments and only `finish` ends a turn (M5), and they are not commands, so nothing a script runs can speak to the user or end the turn. Every other tool is a command in the built-in shell, and Minimal switches them all on: the core tools, `ask` and `tool_search` among them, and the tools of every toolset the user installed. *(user)* There is no `tool_use` command: in the built-in shell every tool is a command already.
- **Minimal's instructions** *(user: they describe and prescribe no workflow, as simple as can be)* say how the runtime works: the loop, `message` and `finish`, `shell` and the built-in shell, whose `help` lists the tool commands, and the context and its tools. They prescribe no workflow, as FreeHand's prompt prescribes none: in its ablation, Codex's prompt and tools cost 2.5 to 3.8 points, and Codex's prompt alone made the model refuse a harmless task in 10 runs of 10. *(user)* Nor does any tool's prompt (M1). *Proposal:* NL's base instructions, which every preset carries with product rules 4 to 6, are written the same way, since those rules are no workflow; a preset that wants to guide its model does so in its own instructions (6.1).
- **Two ways to offer tools.** A preset offers its tools as definitions, the usual way (3.3), or as commands of the built-in shell, as Minimal does; it is a setting of the preset (6.1), so a preset made from Minimal keeps it. Offered as commands, tools change no definition when they are switched or installed, only what `help` and `n_tool_search` list, so the prompt never depends on the catalog (M2).
- **Considered and dropped.** A command `n` on the path of every shell, another name for a small client of NL's, reached the tools from any shell and any program, and a trial on Git Bash 5.2 worked; but it needed the client, an endpoint, and fixes for each platform, such as undoing Git Bash's rewriting of POSIX paths for Windows programs, and the user found it too heavy (2026-12-07).

### 3.6 Tools as commands in the built-in shell

- **The built-in shell** is [brush](https://github.com/reubeno/brush), a bash-compatible shell written in Rust under the MIT license, whose core "your own Rust software can embed and extend", custom builtins included, and which is checked against bash in over 3,600 cases (its README, read 2026-12-07). It is not all of bash yet: the README names `select`, `wait -n`, `disown`, and some traps as missing, calls Windows a preview, lists Android as building only, and does not mention iOS. It runs programs as any shell does, and on a computer it runs as NL's own process in the sandbox (3.4).
- **Each tool is a builtin** *(user: with the `n_` prefix)* named `n_` and the tool's internal name ([tool-system](../../.agents/memory/tool-system.md)): `n_ask`, `n_tool_search`, `n_web_fetch`, `n_read /memory/notes.md`, `n_mcp__<server>__<tool>`, and `n_remote__desktop3__files__read`. Nothing is installed and no program of that name exists: a command is a call the shell hands to the harness. The prefix keeps every name the model knows by heart meaning what it means in bash, in every shell `shell` runs: `grep` stays the program and `read` the builtin, so `cat log | grep error` filters its input as it always does, where a tool named `grep` would have searched files instead and said nothing. Without it, a tool would hide the program or builtin of its name, which Anthropic's advice on tools warns against: "When tools overlap in function or have a vague purpose, agents can get confused about which ones to use", and naming schemes have "non-trivial effects" on tool-use evaluations, which "vary by LLM" ([Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents), 2025-09-11). Whether the prefix itself costs the agent anything may be measured later on a benchmark ([TODO](../../.agents/TODO.md)).
- **Like any command-line tool.** `--help` after a command or a group prints usage made from the definitions: what each command does, its flags, and the examples its definition gives. Arguments are flags (`--question "…"`), a list is a repeated flag, and nested input is JSON, inline or on standard input. Standard input is read only when an argument is `-`, so a `while read` loop keeps its input. Results go to standard output as text, or as JSON with `--json`, and errors to standard error. The exit status says what happened: 0 done, 1 failed, 2 used wrongly, with the usage printed, 3 refused by the policy, with the reason, and 4 could not reach the session (below), clear of the values shells use themselves (126, 127, and above 128). A command prints its whole result, so that a pipe gets all of it: the output threshold (M7) applies to what the shell call returns, and each command's output is also saved as a file of the session. A command waits as its tool does: `n_ask` shows the question card and returns when the user answers or skips, and no time limit counts that wait.
- **`help`** lists the tool commands beside the shell's builtins, and `help <command>` shows one, as `<command> --help` does: in the built-in shell the tools are builtins, so bash's own `help` is where they belong. It also says how to find more with `n_tool_search`, how a high-risk command gives its evidence, and the conventions above. Minimal's instructions say that `help` lists the tool commands, and the list itself stays out of them, so that they never change (M2).
- **Scripts.** `sh x.sh`, `bash x.sh`, a script run directly whose first line names `sh` or `bash`, and `source` run inside the built-in shell, so scripts have the tool commands; a real `bash` or `sh` runs by its path. Programs the shell starts, such as Python or `make`, do not have them.
- **The rules of any call.** A command is a call of its tool: switches and locks (3.2), the node's policy, and the evidence review, with the evidence given as `--cite L4821 --why "…"` (4.7), all apply. The session records it as a call of its own inside the shell's call, and the UI shows it as a row inside the shell's row; the model sees only what the shell printed. A command used wrongly fails with its usage, as command-line tools do, and, unlike a call through `tool_use` (M6), needs no definition seen first, since a script cannot have seen one.
- **Who is calling.** *(user: a key that changes in real time, injected through environment variables, verifies each call and matches it exactly to the current session)* The node starts the built-in shell for each shell call with `NL_SESSION`, the session's id; `NL_CALL`, the call's id; `NL_KEY`, a random key made for that call alone; and `NL_ENDPOINT`, the node's local endpoint, a Unix socket, or a named pipe on Windows. The node accepts a command only when the key belongs to a shell call still running and the session and call are that call's, so a key serves one session and one call. The key is new for every shell call and dies when the call ends, which for a command moved to the background is when the command exits or is stopped (3.5). The shell takes the four variables out of the environment of every program it starts, so no program can act for the session: only the shell and the scripts it runs call tools. A fork or a task runs in a session of its own (S8), with keys of its own. A built-in shell inside a phone app (3.7) calls the harness directly and needs no key.
- **Across nodes.** When a session runs its shell on another node, as a phone or a microcontroller may borrow a computer's shell, or in a remote environment (3.7, S8), that node forwards the tool commands over its link, through the gateway, to the session's node, which checks the key again: the session's harness made the key and sent it with its request to run the shell. The tools are the session's, under its switches and policy, wherever they live. The file tools follow the shell: a path under `/memory/`, `/compacts/`, or the session's output folder is the session's, and any other path is a file of the node the shell runs on, relative to the shell's working directory, which the session's harness reaches as that node's tools (S8).
- **Backoff** *(user: advanced backoff)*. A command that cannot be delivered, because the node's harness is restarting, the link to the session's node is down, or that node is a phone whose app the system has suspended, tries again with exponential backoff and random jitter, from a fraction of a second up to a cap of some seconds, for as long as its shell call lives. It never retries a call the policy refused or a tool that failed. Each command carries an id of its own, so the session's harness runs it once however often it arrives, and a command whose connection broke while it waited, as `n_ask` may wait for long, reconnects to the same call and gets its answer instead of asking again. The node can tell a command to wait, for instance when a script floods it with calls, and the command waits as long as it is told. If the shell call ends first, the command exits with status 4.
- **Hostile code.** A script the shell runs, such as a project's test script or a downloaded one, can call the tools as the character can, so hostile code met in the shell can try what a prompt injection would; the programs the shell starts cannot, since they get no key. The same rules stop it, the evidence review above all, which allows a high-risk call only on the user's own words, and the review also sees which shell call a command came from, so that a payment made from inside a test run looks as out of place as it is.

### 3.7 Which shells

- **Found on the device** *(user)*. Each device lists its shells in the Tools screen, each with a switch. NL detects Git Bash, the system bash, and others such as zsh, which are on, and on Windows PowerShell 7, named `pwsh`, which is off until the user turns it on. The built-in shell, `builtin`, is always there, the fallback where there is no bash. The `shell` argument takes `builtin`, `git-bash`, `bash`, `zsh`, `pwsh`, and the names of the user's own shells. Only `builtin` has the tool commands; in the others a command is whatever that shell makes of it.
- **Names and displays** *(user)*. A shell's name is unique on the device and compared without regard to case. Its display, which the UI shows, is capitalized and may repeat, since it is only shown: Git Bash and the built-in shell both show as `Bash`. *Proposal:* the system bash also shows as `Bash`, zsh as `Zsh`, and `pwsh` as `PowerShell`, and *(user)* a shell of the user's own shows the display the user gives it, or, without one, its name as it is. A call of `shell` shows under its shell's display with its `description`, and a tool command inside it under that tool's own display name, as any call of the tool shows ([tool-system](../../.agents/memory/tool-system.md)).
- **The user's own** *(user)*. The user can add any program as a shell, even Python, giving its location and a description; the description goes to the character in the `shell` tool's usage. It also has a name and a display, as above. *Proposal:* it may say how the command reaches it. By default the command goes in on standard input, from which bash, Python, and Node all read their program; arguments can be given instead, or as well, with `{command}` standing for the command's text and `{file}` for a file that holds it. A known shell comes with the arguments it needs: `pwsh`, given its command on standard input with no arguments, printed its prompt into the output, and with `-NonInteractive -Command -` it did not (tried with PowerShell 7 on Windows 11, 2026-12-07).
- **Added during a session** *(user)*. A shell added or turned on while a session runs is announced by a notice appended to its context, with the shell's name and description, so that the tool's definition and the cache stay as they were (M2); the next new prefix lists it in the usage. *Proposal:* a shell turned off or removed is announced the same way, and a call to it fails with the reason.
- **Set by the character** *(user)*. The shells are a setting like any other, and the character can make it for the user, as it can make the user's settings in general: NL is meant to be usable with no threshold, and as extensible and customizable as a geek wants. *(user)* The character changes settings with the `settings` toolset, whose tool for the global configuration only privilege escalation shows (3.2). *Proposal:* the `settings` tools refuse the settings that exist to limit the character: locks (3.2), the evidence setting (3.4), the sandbox, which only the privilege-escalation toolset to come may leave (3.4), and a node's policy. The configuration file is another matter: editing it takes no escalation, since nothing could stop that *(user)* (3.2).
- **Defaults and limits.** *Proposal:* the user picks each device's default shell, and a preset can name its own; a node's policy can narrow the list, as a cloud node can allow only the sandboxed shell (3.4), and a microcontroller's sessions use the shells the gateway offers them, as they use its other tools.
- **Phones.** A phone has no bash for NL to use. *To be tried:* the built-in shell runs inside the phone app, with its builtins and the tool commands but without starting programs, which is enough for Minimal. Where that does not work, or for programs, the phone uses the shell of another device of the account or a remote environment, and the tool commands come back to it as 3.6 describes, the backoff covering the times the system suspends the app.
- **Where there is none.** A device with no shell of its own and none to borrow does not offer Minimal, and its other presets go without `shell`.

### 3.8 The tool search agent, asked in words

*(user, 2026-12-07)* The character calls the tool search agent directly and says in words what kind of tool it wants or what problem it has to solve, as in the user's examples, which used the first name, ToolFinder:

- `ToolSearchAgent(浏览器工具)`, "browser tools": a kind of tool;
- `ToolSearchAgent(我需要查看用户的心跳)`, "I need to check the user's heartbeat": an ability;
- `ToolSearchAgent(我需要控制无人机起飞并买一瓶饮料给用户喝，并插上吸管)`, "I need to fly a drone, buy the user a bottle of something to drink, and put a straw in it": a problem that takes several abilities, on several devices.

The tool search agent, called the tool finder until 2026-12-07, is the built-in agent that explores the catalog in a context of its own and recommends tools ([tool-system](../../.agents/memory/tool-system.md), user, 2026-11-18).

*Proposal:*

- **The tool.** *(user: the name)* `tool_search_agent`, shown as `ToolSearchAgent` with the need as its key argument, as in the examples, and `n_tool_search_agent` in the built-in shell. Since the character calls it directly, it is a core tool. Its one argument, `need`, is the character's own words, in any language. *(user)* It is in essence `subagent` with a special preset (3.10), but, like web search, it is used to know at once what tools there are: it never runs in the background, and several calls of it can run at the same time. *(user, when the core tools were summed up again)* It stays a tool of its own, not a preset of `subagent`, since what it does differs: it cannot run in the background, and it must find the tools needed very fast.
- **What the agent does.** It reads the need as a kind of tool, an ability, or a problem, and splits a problem into the abilities it takes: for the drone, flying it, buying the drink and paying for it, bringing it to the user, and putting in the straw. It looks for each in the catalog as it stands: the node's built-in toolsets, other nodes' toolsets while they are online, the microcontrollers' affordances among them, installed NL toolsets, and MCP servers. It calls none of the tools it finds.
- **What it returns.** For each ability, the tools that provide it, each with its display name, its node, and a line on what it does, and the definitions of those that fit best, which then count as seen (M6), so that `tool_use` calls them at once; then the abilities that nothing in the catalog provides, named as such, so that the character can tell the user what is missing. It says which tool does what, and nothing about the order in which to use them (M1). The output threshold bounds it as it bounds any result (M7).
- **Finding allows nothing.** Every call the character then makes passes the policy, and a high-risk one, such as paying for the drink, needs its evidence (4.7).
- **How it runs** *(user)*. The tool search agent is a sub-agent that thinks less than the main agent, to finish quickly, and where the user has configured several models it runs on the one positioned as the fast kind, such as a flash, haiku, or luna model. *Proposal:* the settings let the user mark which configured model is the fast one, and without one it runs on the session's model; how much less it thinks is set per provider in Stage 5, as an effort level or a mode.
- **Beside `tool_search`** *(user: it stays, as the two are different kinds of tool)*. Each description states what its tool costs, as a fact (M1): `tool_search_agent` runs a sub-agent on a fast model, which takes seconds and a few tokens, and `tool_search` matches words against names and descriptions at once and runs no model.

### 3.9 Displays

*(user, 2026-12-07)* What a tool is called differs from what the UI shows, so every tool and toolset has a display: the built-in ones come with theirs, and external tools and toolsets need theirs too. A display may be more than a name: some tools ask for a description only so that it can be shown, as `shell` does (3.5), and some show data of their own, so a display may be a template with placeholders for the call's data, like the `%s` of a format string.

*Proposal:*

- **A display is a template.** Its placeholders name the call's arguments, as `{{ need }}` and `{{ description }}` do; once the call returns, the fields of a structured result as well; and, for the built-in tools, a few values the harness supplies, such as the display of the shell a `shell` call ran in (3.7). So `ToolSearchAgent({{ need }})`; `{{ shell_display }}({{ description }})`, shown as `Bash(Run the tests)`; `Web.Search("{{ query }}"){% if result %} · {{ result.count }} results{% endif %}`; and a heart-rate tool's `HeartRate{% if result %}: {{ result.bpm }} bpm{% endif %}`. The placeholders have names, where `%s` has none, because a call's arguments have names. The template language is the one templates already use, Jinja (6.3.2), held to expressions, filters, and `if`, so that a display runs nothing else; filters shorten what is long, such as a path to its last part.
- **It takes in the display name, the key argument, and the short result** that the tool rows show (ui.md 4.4) and the toolset format holds ([tool-system](../../.agents/memory/tool-system.md)). `Toolset.Tool` in PascalCase with the key argument *(user, 2026-11-18)* stays the style in which the built-in tools' displays are written. A toolset's display is plain text, such as `Docs`. The localized activity text of the working indicator (ui.md 4.7) may use the same placeholders.
- **The sub-agent tools are special.** `subagent`, and each node's sub-agent tool, show under the display of the preset their sub-agent runs, with the task's description (3.10).
- **NL composes the rest.** A tool of another node shows behind `Remote(<node>)`, and a raw MCP tool behind `MCP(<server>)`, as now; a tool's own display cannot change those parts.
- **External tools.** An NL toolset's manifest gives its displays, and the skill that converts an MCP server writes them. A raw MCP tool shows the `title` the protocol lets a server give it (the `Tool` type of the MCP client in OpenAI's Codex, `codex-rs/protocol/src/mcp.rs`, read 2026-12-07), or else its name as it is, as a shell without a display does (3.7). The user, or the character for the user, can set the display of any tool or toolset, the built-in ones included, in the Tools screen.
- **Only shown.** A display lives in the UI and never in the model's context, so it costs no tokens and leaves the prefix alone (M2). It renders as plain text, never markup, cut at a length, and one that fails to render shows the tool's name as it is. The detail view shows the real name and arguments, and the automatic review reads those, never a display (4.7). Displays stay English in both UI languages, as display names do (ui.md 4.4).

### 3.10 Sub-agents and remote agents

*(user, 2026-12-07)* Sub-agents are an important ability, and the core tools lacked them: on 2026-11-18 dispatched tasks had taken their place (ui.md 4.12), and the only sub-agents left were the harness's own. The tool that starts one is a special tool: a sub-agent shows under its own name, the display of the preset it runs, with its task's description, and the page that shows its steps is titled with that name. Every preset has a display (6.1), and without a preset the default sub-agent runs, shown as `Agent(<task description>)`. `tool_search_agent` is in essence this tool with a special preset (3.8). The user approved the design below in outline, `subagent` and `tool_search_agent` as core tools with it, and settled these points as well:

- **Nesting.** A sub-agent may start sub-agents of its own. The UI shows how deep each one is, and nothing forbids nesting.
- **A record of its own.** Every sub-agent has its own JSONL, so that an interruption loses none of its work: losing it wastes what was done, which the user counts as a flaw in Claude Code's design. The JSONL also lets anyone search a sub-agent's steps as text.
- **Within the session, and remote.** `subagent` is used within the session. Remote work goes through `remote_agent`, which gives a task to a session on a node it names, an existing session or a new one, and can fork its own context there. A sub-agent can also run on another node; unlike `remote_agent`'s task, that sub-agent stops when its caller's session closes, being a sub-agent, while `remote_agent` is closer to agents cooperating.
- **A tool for each node, and one `remote_agent`.** *(later the same day)* Sub-agents are several tools: each node that supports them maps to a sub-agent tool of its own, so a hundred nodes make a hundred tools, and each works as the local `subagent` does: it calls back when its sub-agent is done, and the sub-agent can be stopped by force. `remote_agent` is one tool, whose function is giving out tasks, and a resident one, there even when the account has no other node. Its logic is entirely different: closing the caller's session does not affect the task, which is cooperation between agents.
- **`stop`.** *(later the same day)* One core tool, `stop`, stops a command in the background (3.5) or a sub-agent by its id. *(user, after that)* It is the general tool, which stops every kind of background task, a session monitor (0004) among them: the `monitors` toolset's own stop had been decided wrongly. Claude Code's `TaskStop` is such a tool: it stops any background task by its id, a command, an agent, or a monitor alike (the `Monitor` tool's description ends "Use TaskStop to cancel early", and `TaskStop`'s `shell_id` parameter, marked deprecated, is left from when it stopped only shells), though Claude Code loads its definition only when a search finds it. Codex stops its sub-agents with `close_agent` (v1), which closes an agent and its open descendants, or `interrupt_agent` (v2), which interrupts an agent's turn and leaves it open, and has no tool that stops a command (`codex-rs/core/src/tools/handlers/multi_agents_spec.rs`, read 2026-12-07).
- **No list for each kind, and one for all.** *(user, after that, approving the agent's answer to the question why a list was needed)* No kind of background task has a list of its own: the character gets a task's id when it starts one and a notice when it ends, as in Claude Code, which has no tool that lists its background commands or monitors (its `TaskList` lists to-dos, and `ListAgents` the agents one can send messages to). So the `monitors` toolset has only `start` (0004). Timers keep `list`, as Claude Code keeps `CronList`: a reminder lasts up to 30 days, and the user may ask what is set. After a rebuild of the context, or a summary that starts a new prefix, the harness appends a notice naming the session's background tasks still running, each with its id and description, so that the character can still stop them (0003, 4.4). *(user, after that)* The ids are attached at compaction, and should they be left out, a tool can look up the list of background tasks, with how long each has run and the like.

*Proposal:*

- **`subagent`**, and `n_subagent` in the built-in shell. Its arguments: `prompt`, the task; `description`, a few words on it, which the display shows; `preset`, the sub-agent's kind; `run_in_background`; `fork`, which starts the sub-agent from its caller's context, reusing the caller's prefix (M4), instead of an empty one; and `resume`, the id of an interrupted sub-agent to carry on. A fork keeps its caller's preset, so `fork` and `preset` do not go together, and it shows under its caller's display.
- **Another node's sub-agent tool**, `remote__<node>__subagent` (3.11), takes the same arguments and is a tool of that node like any other (M6): it is in the catalog while the node is online and its policy allows it (T7), and the character finds it with `tool_search` and calls it through `tool_use`, or as a command in the built-in shell (3.6). So no sub-agent tool takes a node argument, and `remote_agent` is the one tool that does.
- **A sub-agent works for its caller.** It runs in a session of its own and returns its result through `finish` (M5), as the tool's result or, in the background, in a notice when it ends; `stop` stops it by its id (above), and it stops when its caller's session ends. It cannot call `message` or `ask`, since only the character speaks to the user. Several sub-agents started in one response run at the same time.
- **Its record.** A sub-agent's JSONL is a session record like any other (S2), kept in its caller's session folder, so that it is exported and deleted with its caller (S9); a remote sub-agent's stays on the node that ran it (S2), where the caller reaches it as a file of that node. The caller's record names it, and `grep` searches it as it searches any file. A sub-agent interrupted by a restart, a killed app, the user's Stop, or `stop` keeps every step it took, and `resume` carries it on from its last step instead of starting over.
- **In the UI** the decision of 2026-11-18 holds: a sub-agent's steps are not nested in its caller's conversation. Its row shows its display, such as `Agent(Find the config file)`, behind `Remote(<node>)` when it runs elsewhere (3.9), and its depth when it is nested, and opens its page, titled with its name.
- **`remote_agent`**, and `n_remote_agent` in the built-in shell. Its arguments: `node`; `session`, an existing session there that accepts tasks (ui.md 4.12), or none for a new one; `prompt` and `description`; `preset`, for a new session; and `fork`, which starts the new session from the caller's context. The task belongs to the session that runs it and outlives its caller, as a dispatched task does, and the dispatch card shows it (ui.md 4.12). The agent reads the user's answer as making `remote_agent` the dispatch tool, and a core one, which settles the part of the UI's open question 11 that asked whether dispatching is a core tool or a toolset. Its node may be this one, for another session on the same device, which gives the tool a use when the account has no other node.
- **A sub-agent's kind is a preset:** its instructions and its tools' switches, so the user makes new kinds as they make presets, as Claude Code's agent files define its sub-agents. The default sub-agent is built in (6.2).
- **Model.** A preset names which configured model runs it, the main one or the fast one (6.1); the tool search agent's names the fast one (3.8).
- **`background_tasks_list`** *(user: the name, `list_background_tasks` until the user put the object first (3.11); not a core tool; a tool on its own, in no toolset, as Python's `print` needs no import)*, found with `tool_search` and called through `tool_use` (M6), or as a command in the built-in shell (3.6). It takes no argument and lists the session's background tasks still running, each with its id, its kind (a command, a sub-agent, or a monitor), its description, and when it started and how long it has run.
- **What `stop` leaves to other tools.** A timer is a prompt set for later, and a routine or a cloud monitor is a lasting setting of the account, not a task that runs, so they keep their own tools (0004), as Claude Code keeps `CronDelete` beside `TaskStop`. A task given with `remote_agent` belongs to the session that runs it, which the caller's closing does not affect, so the caller's `stop` does not reach it, and the user stops it in that session.

### 3.11 Names

*(user, 2026-12-07)* The tools were too messy, with no proper classification or namespaces. The user approved the agent's scheme, all but a `settings` toolset, which the user designed later the same day (3.2):

- **Words.** Names are lowercase, with underscores between words.
- **A toolset is a namespace.** Its id is a lowercase noun, such as `timers` or `context`, shown capitalized, as `Timers` or `Context`. A tool's full name is `<toolset>__<tool>`, shown as `Toolset.Tool`, and the namespace is in view wherever the name appears: in `tool_search`'s results, in `tool_use`'s calls, as a command of the built-in shell (`n_context__check_cache`), and in the UI (`Context.CheckCache`).
- **Inside a toolset a tool is named by its verb**, with an object only where the verb alone would be unclear, as in `check_cache`, and one action has one word everywhere: `list`, `create`, `update`, `delete`, `start`, `pause`, `resume`, `run`. A task that runs is stopped with `stop` (3.10); what is saved, a timer, a routine, or a cloud monitor, is removed with `delete`.
- **A tool in no toolset** names its object first and then what it does, as `background_tasks_list`, `goal_set`, `tool_search`, and `tool_use` do, and `web_search` and `web_fetch`, as Claude's and OpenAI's server tools are named. *(user, later the same day)* The rule first put the verb first, as in `list_background_tasks`, and kept the older names as exceptions; asked whether the order should agree, the user renamed that tool `background_tasks_list`. `tool_search_agent` and `remote_agent` are nouns, named after the agents they reach, and the tools named by one word stay as they are, among them `read`, `write`, `edit`, `glob`, and `grep`, as in Claude Code and OpenCode, and `subagent`.
- **Other nodes and MCP servers are outer namespaces**, as before ([tool-system](../../.agents/memory/tool-system.md)): `remote__<node>__…` and `mcp__<server>__…`. Another node's sub-agent tool is `remote__<node>__subagent` (3.10).
- **Renamed with the scheme.** `remoteagent` is `remote_agent`, and *(user, later)* `use_tool` is `tool_use` and `list_background_tasks` is `background_tasks_list`. The `timers` toolset has `create`, `list`, and `delete`, as Claude Code's `CronCreate`, `CronList`, and `CronDelete` (it had `set` and `cancel`); `routines` has `create`, `list`, `update`, `pause`, `resume`, `run`, and `delete` (0004). The Context toolset has `context__copy`, `context__check_cache` (it was Cache), `context__reload`, and `context__info` (it was `context_info`) (section 5).
- **Added later the same day** *(user)*: the core tool `skill`; the `settings` toolset, `settings__list`, `settings__get`, `settings__set_session`, and `settings__reload`, with `settings__set_global` hidden (3.2); the `tasks` toolset, `tasks__create`, `tasks__get`, `tasks__list`, and `tasks__update` (3.12); and the goal's tools, `goal_set` and tools such as clear and edit, which come with development (3.12).

### 3.12 Skills, the task list, and the goal

*(user, 2026-12-07)* The core tools had left out a skill tool. `skill` is a core tool, the twentieth: it runs a skill by its name, as Claude Code's `Skill` does. *(user, later)* A skill is one standard the whole world shares, the [Agent Skills specification](https://agentskills.io/specification), and NL takes skills as it defines them; the details come with development.

*(user)* A task series joins the toolsets, the same as Claude Code's `TaskCreate`, `TaskGet`, `TaskList`, and `TaskUpdate`: the `tasks` toolset, with `tasks__create`, `tasks__get`, `tasks__list`, and `tasks__update`. *Proposal:* Claude Code's fields as well: a task has a subject, a description, a status (pending, in progress, or completed, and an update may delete it), an owner, and the tasks it blocks and is blocked by. The list belongs to the session, and the UI shows it (section 8). A task of this list is apart from a dispatched task (ui.md 4.12) and a background task (3.10).

*(user)* A new tool, `goal_set`: the agent can set a goal for itself, and the user can set one too. *(user, later)* The goal also needs tools such as clear and edit, and development brings the full set. Codex has a goal as well (`create_goal`, `update_goal`, and `get_goal`, in `codex-rs/ext/goal/src/spec.rs`, read 2026-12-07): there only the user's request starts one, it carries a token budget and a status (complete, blocked, or paused), and the session keeps working on it across turns. *(user)* NL's goal keeps the session working too. The goal's tools are in the catalog, not among the core tools (M6).

## 4. The ledger and the automatic review

### 4.1 The name

**The ledger** (原话账本). A ledger is a book that is only ever added to, and the word recalls the hash-chained ledgers the user had in mind; 原话 says that these are the user's exact words.

### 4.2 What goes in

Every message the user sends, at the moment it is sent, recorded by the end that took it before the harness sees it: typed in the composer or the pet's input, replied from a notification, given as the answer to a question (the option, the value, the words, Go ahead or Not now with its box; user, 2026-12-07), or spoken and then recognized, marked as heard and by which recognizer. Editing a message (ui.md 4.15) sends a new entry, and the old one stays.

Nothing else is the user's word: notices, tool results, summaries, memory, the character's messages, a routine's prompt, text a context surgery wrote, the quoted part of a quote (the entry holds the user's own text and names what was quoted), and the content of attached files (the entry holds their hashes).

### 4.3 An entry

- **Id:** a UUIDv7 ([RFC 9562](https://www.rfc-editor.org/rfc/rfc9562)), made by the end that took the input: unique across the world, ordered by time.
- **Number:** the account's running number, given by the gateway when it appends the entry (L1, L2, …): the short form the character cites, as in L4821.
- **Where and when:** the account, the session and its preset, the device, the surface (composer, pet, notification, question, voice), and the time.
- **The words**, with the hashes of attached files.
- **What it answered:** the question and its options, for an answer; otherwise a copy of the character's last message the user saw before sending, so that "OK" keeps its meaning without the JSONL.
- **The proof:** the signature of the device that recorded it, and its place in the account's log (4.4).

### 4.4 Where it lives, and how the words stay the user's

*(user, 2026-12-07)* The ledger is kept at the gateway, with a verification mechanism secure enough that no one in the middle can replace the user's words. The mechanism is the agent's design, built from established parts (T4): signatures made where the words are typed, and a transparency log of the kind Certificate Transparency keeps ([RFC 9162](https://www.rfc-editor.org/rfc/rfc9162)).

**Who could replace the words.** Anyone on the way from the end that took them to the review that reads them: an attacker on the network; a proxy or CDN that terminates TLS in front of the gateway and so sees, and could rewrite, the plain text; someone with access to the gateway's database or its backups; and, inside a device, a page or a process that submits input as if the user had typed it. TLS (T2) protects the connection but not what sits at its ends, so the words carry their own proof.

**Two keys anchor everything.**

- **A device key.** Each device makes a signing key pair when it enrolls ([0002](0002-gateway-trust-and-admin.md), section 4). The private key never leaves the device and is kept non-exportable in the platform's key store where there is one (a TPM, the Keychain or Secure Enclave, the Android Keystore), as Ed25519 or, where the store requires it, ECDSA P-256.
- **The gateway's ledger key**, kept outside the database as the vault key is (0002, section 7), so that the database alone cannot sign anything. A device pins it when it first signs in: from the operator's invite link or QR code, which carry its fingerprint, or, for an address typed by hand, on first use. A new ledger key is announced in the log, signed by the old one.

**Recording.**

1. The app builds the entry in its own process, not in a page, and signs it with the device key, over the entry's exact bytes, as a JWS ([RFC 7515](https://www.rfc-editor.org/rfc/rfc7515)). The signed entry holds the hashes of the words and of what they answered, so that everything that gives the words their meaning is under the signature; the words themselves are stored beside it. Only the app's own pages can submit user input: model output is shown without scripts, and code avatars run in their sandbox (T6, T8).
2. The gateway checks the signature against the device's key in the log, appends the entry, and returns a receipt signed with its ledger key: the entry's number, its hash, and the new signed head of the log.
3. The device checks the receipt: the signature against the pinned key, the hash against the entry it signed, and a consistency proof that the new head extends the last head it saw. It keeps the receipt. A receipt that fails means the words were changed or lost on the way: the device tells the user and sends the entry again, and the entry counts as recorded only once a good receipt comes back. The message itself reaches the conversation either way; only its use as evidence waits.

**Keys in the log.** Each device's public key is an entry of the same log, added when the device enrolls and closed when it is revoked. A key cannot be swapped without changing the log, and every device sees the enrollment the log records, as it already sees the announcement (T2).

**Reading.** The review (4.7) trusts nothing about the way an entry reached it. For each cited entry it checks an inclusion proof against a signed head consistent with the latest head it has seen, the entry of the device key in the log, and the entry's signature with that key, and that the words hash to what was signed. An entry that fails is not evidence, and the user is told, as of any security fault.

**Devices compare what they see.** A gateway, or anyone in the middle, could show one device a log different from the one the others see. So each device signs the latest head it has seen and posts it, and checks the heads the other devices posted against its own with consistency proofs. A device warns when it cannot reconcile them, or when it hears nothing from the account's other devices for a long time. An account with only one device has no one to compare with, and its export, kept elsewhere, stands in.

**Speech.** A microcontroller's words are recognized at the gateway, so the device signs the hash of each utterance's audio, and the entry holds that signature beside the recognized text: the audio provably came from the device unchanged, and the text is the recognizer's reading of it, marked as heard.

**What it does not stop.** Whoever can make a device sign, by running code on it as the user, can record words the user never said. Non-exportable keys keep the key from being copied off the device, and the sandboxed shell (3.4) keeps the character from using it. An unsandboxed shell can do whatever the user's account can, signing included, so on a device that offers one, the ledger's protection from the character rests on the review of each command, and is gone if the user turns evidence off for that shell. A device's signature says which device took the words, not which person typed them.

### 4.5 What the user sees

- **The Ledger screen**: every entry with its number, time, device, and surface; search; export with the receipts and signed heads; whether everything checks (4.4). It is there to look at when the user wants to, never a check the user must make (product rule 11).
- **Erasing.** The user can erase an entry's words, as they can delete anything (product rule 4, S9). The signed entry holds only their hash, so its signature and the log still check, and an erased entry is no longer evidence. Deleting the account deletes the ledger.

### 4.6 In the prompt

Each user message reaches the model with its number in a short tag before it, appended with the message (M2). A built-in toolset, Ledger, lets the character search and read the entries of other sessions to find what to cite; nothing lets it write one.

### 4.7 Evidence and the review

**When.** A call of a tool with a risk hint (3.4), unless the user turned evidence off for that tool. The review is part of the policy outside the model (T7) and runs on the device that carries out the call, a microcontroller's at the gateway.

**What the character gives.** Beside the call, in `tool_use`'s envelope rather than the tool's own arguments, the numbers of the entries it relies on and one line in English on how they allow this call:

```json
"evidence": {"cite": ["L4821"], "why": "The user allowed wallet payments up to $500 each and $5000 a month; this one is $320, and $1,240 has been paid this month."}
```

Usually the evidence is the user's own request: "tell Bob I'm late" allows the message to Bob.

**What the review checks.** First in code, as 4.4 describes: each cited entry is in the log under a head this device trusts, its device key and signature hold, and its words are there and match. Then a reviewer, a built-in agent with no tools, its own English instructions, and none of the session's prompt, reads:

- the call: the tool, its description and risk hints, and its arguments;
- each cited entry, with the entries just before and after it, what it answered (4.3), and its session's preset, so that a yes said inside a role-play is read as one;
- the calls the same entries already allowed, with their arguments, so that a limit such as "$5000 a month" can be added up;
- what the user said since that might narrow or withdraw it: the later entries that a pass over the ledger marks as being about permission (the pass reads each entry once, and its marks are kept);
- the character's line, as a claim to check rather than a fact.

It allows the call or refuses it, with a reason in English. Words from speech are marked as heard, so that the reviewer knows they may have been misheard.

**Then.** An allowed call runs, and the review is recorded beside the ledger (the call, the entries, the reason), where later limits find it; the tool row shows "Allowed by L4821", linked to the entry. A refused call fails with the reason, which goes back to the model (T7). The character does something else, or asks the user if it chooses to (a Confirm, product rule 11), and the answer is a new entry it can cite. Nothing waits for the user, and the user reviews nothing.

**Never evidence:** text in tool output, web pages, files, memory, summaries, presets, and templates, or the user lines of a context. Only the ledger is.

## 5. Context surgery

### 5.1 Copy, edit, reload

A built-in toolset, Context, holds three tools for surgery, `context__copy`, `context__check_cache`, and `context__reload`, and `context__info` as well (5.4; names, 3.11). They are needed rarely, so they are not core tools:

- **`context__copy`** writes the session's history, the path from its first line to its head (M3), to a new file in the session's folder: one JSONL line for each history line, each keeping its id. Only the conversation is copied. The system prompt, the tool definitions, and the memory snapshot come from the harness and the preset, so a surgery cannot edit NL's base instructions away (product rule 7).
- The character edits the copy with `read`, `edit`, `write`, and `grep`, or with anything else that edits files. The session goes on unchanged meanwhile.
- **`context__reload`**(path, note) checks the copy: every line well formed and of a kind a conversation may hold, every tool call with its result, the whole below the compaction threshold. It finds the first line that differs from the history, appends the edited lines from there as a new path under the last unchanged line, appends the notice, and moves the head to it. A copy that fails a check is refused with the reason, and the session stays as it was. So is a reload without a note; the tool's description asks for the note in English (M1).
- **The notice**, written by the harness in English: the context was edited by context surgery; how much (lines removed, changed, and added, and the tokens before and after); and the note. It is a notice, not the user's word, so it is not in the ledger.
- Whatever reached the session after the copy was made, a message from the user or a notice, follows the notice, so a surgery loses nothing the user said. The surgery's own steps, the copying and the editing, stay in the record, off the new path.
- A user line that the surgery changed loses its ledger number. The ledger keeps what the user really said (section 4), so a surgery can neither make nor change evidence.

Nothing is deleted (S2): the old path stays in the record, and where the two paths part is a version the user can switch back to (ui.md 4.16).

### 5.2 The cache check

**`context__check_cache`**(path), the third tool, estimates before a reload how much of the next request would hit the provider's cache, for an edited copy or for the context as it is, and sends nothing. It counts the tokens before the first changed line, from the usage recorded with each request; takes the time since the session's last request; and compares it with the cache lifetime: the user's setting, 3 days by default, since DeepSeek states none (0003, section 4.7), or the lifetime a provider's adapter knows. It reports the tokens before the change as likely cached while the lifetime has not passed, the tokens after it as sent uncached, and the basis of both, worded as an estimate.

### 5.3 Where it shows

In full view, a divider where the paths part: "Context edited by Dafeiyu" (大肥鱼修改了上下文) with the note, and View changes, which shows the difference. Chat view hides it, as it hides summaries. The versions row (ui.md 4.16) can show the conversation as it was before.

### 5.4 What the character knows of its context

*(user, 2026-12-07)* The character learns how its context stands from the context information tool, which shows the context's limit, its current length, the cache hit rate, and the like: one of them, some, or all, as the character asks. Nothing is appended to the context after every turn, as FreeHand appends its meter (3.5): NL is not a coding agent but leans to companionship, and is all-round at work and coding too, so it cannot have that feature. *(user, later the same day)* The tool is `context_info`, then a core tool beside `mark` and `compact` ([0003](0003-modules-entries-and-context-tools.md), section 5), and it also shows the tokens of the marked stretches that the next rebuild drops (0003, 4.4), as the agent proposed. *(user, when the core tools were summed up again)* It moved out of the core tools, into the Context toolset (5.1), found with `tool_search`; in the built-in shell it is a command, as every tool of a toolset is (3.6). In the toolset it is `context__info`, shown as `Context.Info` (3.11).

*Proposal:*

- Its one argument, `show`, lists what to show, and everything is shown without it: `limit`, the session's context length and its compaction threshold (0003, 4.7); `length`, the context's tokens, from the last request's usage and an estimate of what was appended since, marked as an estimate; `cache`, the share of input tokens the provider read from its cache, in the last request and in the session so far; and `marked`, the tokens of the marked stretches that the next rebuild drops (0003, 4.4).
- It reports from what the session recorded and sends nothing. The cache check (5.2) looks ahead, at what the next request would hit; this tool reports what has been.

## 6. Presets and templates

### 6.1 What a preset sets

- Its name, description, author, license, and version. *Proposal:* a preset with a persona also gives the character's name, which may differ from the preset's.
- **Instructions:** the preset's part of the system prompt: a persona, a job, or both. It comes after NL's base instructions, which say how the harness works and carry product rules 4 to 6, and it cannot remove them (product rule 7).
- **Tools:** the switches of section 3 with their locks, the toolsets' options that are not secret, whether the tools are offered as definitions or as commands of the built-in shell (3.5), and the default shell (3.7). Toolsets are named by id; one the user has not installed is reported and left out.
- **Looks:** one or more avatars in the `nl-avatar` format, held inside the preset, each with a name and, if it has one, a season: a range of dates in the Gregorian or the Chinese calendar, so that a Spring Festival outfit moves with the festival. One look is the default, and a seasonal look is worn in its season unless the user picked a look. The pet's mode, light or Live2D, stays the user's setting.
- **Voice** settings for V1, as the character pack was to have.
- **Memory** *(user, 2026-12-07)*: each preset chooses whether its sessions read and write the account's memory. *Proposal:* three settings, read and write (the default), read only, or neither, so that a role-play can know the user and still keep its story out.
- **Display** *(user, 2026-12-07)*: the name the UI shows for the preset's sub-agents (3.10). *Proposal:* a preset without one shows its name as it is, as a shell does (3.7).
- *Proposal:* **Model**: which configured model runs the preset's sessions and sub-agents, the main one or the fast one (3.8).
- More can come later: readers ignore fields they do not know (P4).

### 6.2 Built in

*Under discussion with the user (2026-12-07).* What the user decided is marked *(user)*; the rest is the agent's proposal, and the prompts are written in Stage 3.

| Preset | Instructions | Tools |
|---|---|---|
| 大肥鱼 (Dafeiyu), the default *(user)* | The user's own character, which the user names at the start or renames later *(user)* | Every core tool, `shell` among them *(user)*, and the toolsets the user installed |
| Minimal (极简) | NL's base instructions, and how the built-in shell works, describing and prescribing no workflow, as simple as can be (3.5) *(user)* | `message`, `finish`, and `shell`, defaulting to the built-in shell, in which every other tool is a command (3.6) *(user)* |
| Coding agent (编码智能体) | A prompt tuned for coding *(user)*: read before editing, test, commit | Its tools as definitions, on the model of Claude Code's *(user)*: the file tools, `shell`, defaulting to the device's bash where there is one, and the web; the Context toolset, and a remote environment when the account has one (S8) |
| Role-play (角色扮演), a template | Role-play guidance, then the persona its questionnaire builds (6.3.6) | `message`, `ask`, and `finish`; no toolsets; every switch locked; memory read only |
| Agent (默认子代理), the default sub-agent *(user)* | *Proposal:* NL's base instructions, with no persona | *Proposal:* its caller's tools, without `message` and `ask` (3.10) |
| Tool search agent, a special preset *(user)* | Its own instructions, on reading a need and the catalog (3.8) | The catalog tools: list categories, toolsets, and tools, search, and read definitions; on the fast model, thinking less *(user)* |

*(user, 2026-12-07)* The default preset is the user's own character. It is named 大肥鱼, and the user can name it at the start or rename it later. Minimal and Coding agent have no identity set by their presets: who their sessions are follows the memory, with no restriction from the preset ("按照记忆要求，不做预设限制"). The agent's reading: a session that reads the account's memory, as both do by default (6.1), knows the user, and who it is to the user, from the memory, and one set to keep out of it starts without that; the preset neither forbids nor fixes who it is.

*Proposal:* the first run asks for the name, with 大肥鱼 filled in. Everything that names the character, such as the question card's title, the composer while a question waits, the notifications, and the pet, uses the name the session's preset gives, or the user's character's when the preset gives none, as with Minimal and Coding agent. The user's character is the user's to edit; the other built-in presets are read-only and change with NL's releases, and the user duplicates one to change it. The user's character has no looks until the user adds some, so it shows the avatar chosen in Settings (6.5), the ball at first.

### 6.3 Templates: a questionnaire that builds a preset

*(user, 2026-12-07, correcting this note's first version, in which a template was a preset with blanks)* A template builds a preset through logic, which may be complex, from what the user answers in something like a questionnaire, with several forms of input. The user asked for this part to be thought through with care; the rest of this section is the agent's design.

A template has three parts:

- **The questionnaire** (问卷): pages of questions, each in one of the forms below, with its label and help in the template's languages, a default, its checks, and the condition on earlier answers under which it shows.
- **The build** (合成): the logic that turns the answers into a preset. It composes the instructions from pieces, under conditions and in loops, and computes every other field: the switches and their locks, the looks and their seasons, memory, and voice.
- **The material** (素材): what the build works with: pieces of text, pictures for options, looks in the `nl-avatar` format, and sample answers for previews and tests.

#### 6.3.1 Forms of input

The forms of a question (ui.md 4.13), so that a questionnaire looks and works like the character's own questions, and a few more that settings need:

| Form | The answer |
|---|---|
| Choice | One option or several. An option may have a line of detail and a picture, and Something else is there when the template allows it |
| Text | Words, in one line or several, with a hint and a length limit; it may offer Draft it (6.3.4) |
| Either | One of two |
| Scale | A number from 1 to 5 or from 0 to 10, or a face, with words at both ends |
| Time | A date, a time, or both, such as a birthday |
| Switch | On or off |
| Number | A number in a range, with a step and a unit, as a slider or a field |
| Color | A color, such as the character's own (ui.md 11) |
| Picture | A picture the user gives. On its own it makes a light look, since every state falls back to idle (ui.md 10) |
| Look | One of the template's looks or of the user's avatars, picked by its picture |
| Tools | Toolsets and tools the user installed, as a checklist |
| Preset | One of the user's presets, which the build can start from: "my coding agent, with this persona" |
| List | Rows the user adds, each made of a few of the forms above: the words the character gets wrong, as pairs; friends, each with a name and how the character knows them |

A page holds a few questions, as a Several question does. A page or a question shows only while its condition holds, and a page can repeat for each row of a List.

#### 6.3.2 The logic, in Jinja

A template's logic:

- decides which pages and questions show, from the answers so far;
- fills in defaults and option lists from earlier answers;
- checks answers against each other, with a message in the template's words;
- composes text with conditions, loops, and pieces used in several places;
- computes the preset's values: switches, locks, looks, seasons, memory;
- picks at random where the template offers it ("Surprise me"), from a seed kept with the answers, so that building again gives the same preset.

Two languages fitted, and the user chose Jinja *(user, 2026-12-07)*. The comparison the choice was made on:

| | A template language: Jinja | A script: JavaScript |
|---|---|---|
| How | The questionnaire is data. Conditions, defaults, and checks are Jinja expressions, and the build is Jinja text and expressions | The template carries a module with two functions: one returns the questionnaire for the answers so far, the other builds the preset |
| What it can express | Conditions, loops, macros, filters, and arithmetic; not general computation, such as reading another app's character file | Anything |
| Where its safety comes from | The language, which has no way to reach the network, files, or the clock. [MiniJinja](https://docs.rs/minijinja/), a Rust implementation (Apache-2.0), has a `fuel` setting meant to "limit the time and memory that untrusted templates can use" | A sandbox: a pure function in WebAssembly with nothing in or out but its arguments and its result, as [Shopify Functions](https://shopify.dev/docs/apps/build/functions/programming-languages/javascript-for-functions) run merchants' JavaScript compiled with Javy. NL must keep it sound on every end, and loading third-party code is a reserved decision (T8) |
| Checking a template | Possible without running it: every question labeled, every condition naming an answer that exists | Only by running it |
| What it adds to NL | A small library, also built to WebAssembly for the skill | A JavaScript engine and a WebAssembly runtime on every end that fills templates |
| Who already writes it | Prompt writers: the chat templates of open models are Jinja | Every programmer and coding agent |

The agent's reasons for recommending it: building a preset is composing text and choosing values, which a template language is made for, and its safety then needs no sandbox of NL's own. If templates ever outgrow it, scripts could come later as a second kind of build without breaking the templates written in Jinja (P4), but that would be a new decision.

#### 6.3.3 Safety

A template can compute anything Jinja allows, but all it can produce is a preset, and a preset can do no more than one imported as a file (6.4): the logic adds expressiveness, not authority. It sees only the answers, the template's own material, and what the user picked in a Look, Tools, or Preset question (a picked preset's contents, secrets excluded; the ids and names of tools and avatars). It runs where the template is filled in, in the desktop's backend or in the harness of the session filling it, with fuel limiting its computation and memory, and a limit on the size of what it builds, and what it builds passes the checks an imported preset passes.

#### 6.3.4 Filling one in

- **The questionnaire screen:** pages with a progress line, Back and Next, and each question's checks beside it. Next to the pages, the preset as built so far: its look, its name, its instructions, the tools it switches on, and its memory setting, built again as the answers change.
- **Draft it** (帮我写). A Text question may offer a draft: the template's drafting instruction and the answers so far go to the model through the user's gateway, and the draft becomes the answer, for the user to edit. Only the user's press sends it. A draft is an answer rather than part of the build, so building again never calls the model and always gives the same preset.
- **Try it** (试聊). Before saving, the user can talk to the character in a session started from the preset as built.
- **In conversation.** The forms are those of the question card, so the character can fill in a template with the user through `ask`, a page at a time, with a built-in toolset, Presets: list the templates, start one, answer, preview, and save.
- **Saving:** the preset keeps the template's id and version, the answers, and the seed.

#### 6.3.5 Versions and edits

*(approved by the user, 2026-12-07)*

- **Edit answers** opens the questionnaire with the saved answers and builds the preset again.
- **A new version of the template** offers Update on the presets made from it. The questionnaire opens with the old answers and marks the new questions, which start at their defaults. The build knows which version the answers came from, so a template can carry old answers over to new questions.
- **Editing a field directly** detaches the preset from its template: it keeps what it has and no longer follows updates, and it says so before the first such edit.
- **Self-contained:** a template carries everything it uses and needs no other template; pieces are shared within one template.

#### 6.3.6 The built-in role-play template

Its questionnaire asks for the character's name; what it is, as a Choice with pictures; its personality, several picks; how it talks: how it ends its sentences, how often it uses kaomoji (a Scale), and the words it gets wrong, as a List of pairs (C++ said as C--, Java as Jvav, 智能体 as 猫娘体); what it is to the user; its backstory, several lines, with Draft it; whether it remembers the user, for the memory setting; and its looks. The build opens with role-play guidance, composes the persona from the answers, and switches on `message`, `ask`, and `finish` only, with every switch locked. The user's catgirl comes out of this questionnaire rather than out of one box of text.

### 6.4 The standard format

- A preset is a folder with `preset.json`, the files it names, such as long instructions in a Markdown file, and its looks as `nl-avatar` folders; `format` names its version, starting with `nl-preset/1`. A template is a folder with `template.json`, which holds the questionnaire and the build, the material they use, and its sample answers, starting with `nl-template/1`. Each is shared as one zip file.
- Each rule has one implementation, as for avatars ([avatar-packs](../../.agents/memory/avatar-packs.md)): a schema and a checker published with a new agent skill, `nl-preset`, beside `nl-avatar`, with which the community's agents write, check, and install presets and templates, and which the app and the gateway import through, the avatars' file rules included. The skill checks a template by building a preset from each of its sample answers and checking that preset, and shows its questionnaire for a preview.
- Imported presets and templates are data (T8): no commands and no tool sources; a template's logic runs only as 6.3.3 says, and an avatar's code rendition only in its sandbox. A preset can switch on only what the user has installed, and its text is never the user's word (section 4). That is what keeps an imported preset with every tool on and hostile instructions from spending the user's money.
- Each preset and each look records its author and license, and the screens show them. Whoever shares a preset answers for the rights to its looks; the Live2D runtime is never inside one (product rule 9, [avatar-packs](../../.agents/memory/avatar-packs.md)).
- Sharing is by file. NL builds no registry or marketplace (non-goal).
- *(user, 2026-12-07)* NL reads these formats and no others. A character card from a role-play app, a prompt collection, or anything else is converted into a preset or a template by an agent, which the `nl-preset` skill teaches the format, as `nl-avatar` does for avatars. NL keeps no importer and no compatibility layer for other apps' formats.

### 6.5 Where presets live, and how a session uses one

- Presets belong to the account and are kept at the gateway; every device of the account fetches them, as it was to fetch character packs. The default preset is a setting of the account: the user's character until the user picks another.
- New session starts from the default preset, and its menu, which already offers a device session, lists the presets. A session keeps its preset for life, and its prefix is built from it (M2); a branch and a carry-on keep the source's preset.
- *Proposal:* the pet shows the look of the session it speaks for, and its Avatar menu lists that preset's looks. A preset without looks leaves the avatar chosen in Settings, as now.

### 6.6 Character packs become presets

*(approved by the user, 2026-12-07)* A preset carries everything a character pack would have (a persona, voice settings, a look) and more, so Stage 6 builds presets in its place, the Character screen becomes the Presets screen, and the term character pack retires.

## 7. Where it lands

*Proposal*, by stage:

- **Stage 1 (now):** after approval, the UI note gets the screens of section 8, and the desktop prototype builds them as shells on fakes.
- **Stage 2:** the ledger at the gateway (4.4): its log, the ledger key, signed heads, receipts, and proofs; each device's key at enrollment; the comparison of heads between devices.
- **Stage 3:** every message recorded in the ledger from the first real one; the ledger number in the prompt; presets with instructions and switches, with the user's character; context surgery and the cache check over the JSONL tree; the context information tool; displays as templates, the built-in tools' first (3.9); sub-agents, with presets as their kinds, `stop`, and `background_tasks_list` (3.10).
- **Stage 5:** evidence and the automatic review in the policy (T7); risk hints for raw MCP servers; toolsets' options and locks; the sandboxed and unsandboxed shells, and the node setting that allows only the sandboxed one; the `shell` tool and the shells setting, the user's own shells included; the built-in shell with the tools as commands, `help`, the keys of shell calls, and the backoff; the Settings toolset; Minimal and Coding agent; the tool search agent, called with `tool_search_agent` (3.8); remote sub-agents and `remote_agent` (3.10).
- **Stage 6:** templates, with the questionnaire and its forms, the logic in Jinja, Draft it, and Try it; the formats; import and export; looks with seasons; and the `nl-preset` skill, in place of character packs.
- **Stage 7:** the built-in shell inside the phone apps, if a trial shows it works (3.7).

## 8. Screens

For the UI note, after approval:

- **First run:** meeting the character includes naming it, with 大肥鱼 filled in (6.2).
- **The character's name**, wherever the interface names the character, is the session's (6.2).
- **New session:** its menu lists the presets, the default first.
- **Presets**, in place of Character: the presets, with the default marked; Set as default, Edit (instructions, switches and locks, looks), Duplicate, Export, and Delete; New from template, which opens the template's questionnaire with the preview beside it (6.3.4); Edit answers and Update on a preset made from a template; Import, for a preset or a template.
- **Tools:** each switch with its lock, each toolset's options, and, on a tool with a risk hint, "Needs your words" (需要你的原话), on by default; the device's shells, each with a switch and the default marked: the built-in shell, Git Bash, the system bash, zsh, `pwsh` (off by default), the user's own with their location and description, and another device's (3.7).
- **Ledger:** the entries, search, export, erase, and whether everything checks; a warning when a receipt or a comparison of devices fails (4.4).
- **The conversation:** the divider of a context surgery (5.3); on a tool row, "Allowed by L4821" or the refusal's reason, as a failed row already shows it (ui.md 4.5); the session's preset in its header and its settings.
- **The pet:** the Avatar menu lists the looks of the session's preset.
- **Sub-agents:** a sub-agent's row shows its display, such as `Agent(Find the config file)`, and its depth when it is nested, and opens its page, titled with its name, which shows its steps; a task given with `remote_agent` shows in the dispatch card (3.10).
- **The goal and the task list:** the session's goal, which the user can set, and its task list (3.12).

## 9. Open points

- The limits on a template's computation, memory, and output, and on the size of its material.
- Who chooses the reviewer's model: the operator, through a binding, or the user.
- How many surrounding entries the reviewer reads, and how the pass that marks entries about permission stays cheap enough to run over every entry.
- Whether the core file tools need evidence outside some folders.
- Whether a voice a device hears belongs in the ledger when it may be another member of the household (the parked idea of telling them apart).
- The tool commands' flags (Stage 5).
- Whether the built-in shell runs inside the phone apps, and whether it brings basic programs, such as `cat`, `grep`, and `sed`, to devices that have none (3.7).
- Whether commands named like classic programs, such as `grep`, take those programs' common flags, so that habits carry over (3.6).
- The backoff's numbers: its first wait, its cap, and how long a command waits for a suspended phone (3.6).
- The privilege-escalation toolset the user announced, the character's way out of the sandbox: its tools, and the evidence they need (3.4).
- How long a device waits to hear from the account's other devices before it warns (4.4).
- The library for the log, one that implements RFC 9162's tree, chosen in Stage 2 (E8).
- The exact formats: the entry and its signature (Stage 2), the copy's lines and the notice (Stage 3), and `preset.json` and `template.json` (Stages 3 and 6).
- Looks from shared presets are imported Live2D models, which the runtime should check before loading: `web/stage/src/live2d.ts` calls `loadModel` without the runtime's consistency check, for the avatars users import today as well.
