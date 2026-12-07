# Timers, monitors, and routines

**Status: approved by the user on 2026-12-06, with the amendments marked in the text and listed in section 5.** The details still marked *proposal* were the agent's and were approved with the rest; their numbers are starting points that Stage 5 measures (E7). The user asked for two kinds of scheduled and event-driven work: inside a session, timers and monitors that have a maximum lifetime and end with the session; and at the gateway, triggers and schedules that last until they are removed, such as collecting the news every day or reacting to a new pull request on GitHub. It builds on [0003](0003-modules-entries-and-context-tools.md) (a microcontroller's harness at the gateway, the core tools) and fills in the routines of the [Stage 5 roadmap](../../.agents/plan/roadmap.md#stage-5-extend-tools-routines-remote-capabilities).

## 1. What the references do

Read on 2026-12-06: the Claude Code source in `.ref/claude-code` (`69593ba`, 2026-06-19), the Codex source in `.ref/codex` (`ee344ca`, 2026-11-15), and Claude Code's [scheduled tasks documentation](https://code.claude.com/docs/en/routines). The other products were read only through third-party guides and announcements found by search on 2026-12-06, so their details are less certain.

| Reference | What it has | What NL takes |
|---|---|---|
| Claude Code, session cron (`CronCreate`, `CronList`, `CronDelete`) | A prompt queued into the session on a five-field cron, one-shot or recurring; jobs live only in the session and end with it; at most 50 jobs; recurring jobs expire after a set age (7 days in the source read, 30 days in the current tool text) and fire one last time; jobs fire only when the session is idle; a deterministic per-job jitter spreads load away from :00 and :30 | Session timers (section 2): same shape, an expiry, firing only between turns, jitter |
| Claude Code, `Monitor` | Runs a script; every line it prints is an event delivered to the session; at most 30 minutes, then re-armed; too many events stop it; the filter must catch failures as well as success | Session monitors (section 2) and cloud monitors (3.4): events as lines, a rate limit, and the facts behind its advice in the tool's description, without the advice *(user, 2026-12-07: no tool's prompt sets a workflow, M1)* |
| Codex, `sleep` | Waits up to 12 hours inside a turn; new input ends the wait early | Not taken: a turn that waits holds the session; in NL the turn ends with `finish` and a timer or monitor wakes the session |
| Claude Code, cloud scheduled tasks (formerly routines) | Saved prompts that run in the cloud as a new session per run ("two PR updates produce two independent sessions"), started by a schedule (cron, one-off; minimum interval one hour), an HTTP `/fire` call with a per-task bearer token, or a GitHub event (pull request, issue, release) with filters; the saved prompt is the run's assignment, while fire text arrives wrapped and labeled untrusted and can never approve anything; hourly caps per task and per account. In a session, the model manages them through `RemoteTrigger`, a deferred tool it loads with tool search, guided by the `/schedule` skill | Routines (section 3): the same three triggers, the same trust rule, caps; a hidden tool to create them (3.1) |
| ChatGPT scheduled tasks | The user picks per task: standalone tasks open a new chat on every run; tasks made in a chat return to that chat and reuse its history, and pause if the chat is deleted. Users ask for more, such as a new chat per day | Both modes (3.2) |
| OpenClaw cron | `isolated` runs a fresh session per run and announces a summary; `main` enqueues an event into the main session for its next heartbeat, with that session's context. Guides recommend isolated for most jobs | Both modes; new each run as the default |
| Manus Scheduled Tasks 2.0, Perplexity Automations | Recurring work continues in the same task, so each run builds on the previous one; a history of runs and what triggered them | The continuing mode, carried on through archives (3.2) |

## 2. In a session: timers and monitors

Both belong to the session that made them: they appear in its record, and the user sees them on the session. *(user, 2026-12-06)* Archiving does not cancel them. Auto archiving exists to save tokens, so an idle session archives whether or not it has timers, and a timer that fires after its session has archived carries the session on from its archive summary, as a reused routine session does (3.2). *(user, 2026-12-06)* Monitors follow the same rule, and the user's End session cancels both.

**Timers.** *(user, 2026-12-06: the same design as Claude Code's session cron.)* The model sets a timer with a prompt and a time: once at a moment or after a delay, or repeating on a cron expression. When it fires, the harness appends the prompt to the session as a notice (M2) and starts a turn.

- Fires only between turns; a timer due during a turn waits for the turn to end.
- **Lifetime:** a timer ends when it has fired for the last time or when it reaches its maximum age, 30 days, as in Claude Code, whichever comes first; a repeating one fires one last time at its maximum age and says so. Work that should outlive that is a routine (section 3).
- Repeats at most every minute; at most 50 timers per session; a per-timer jitter of a few seconds to minutes; all as in Claude Code.

**Session monitors.** The model starts a session monitor on a watchable source; each event becomes a notice in the session and wakes it if it is idle. Cloud monitors (3.4) use the same event protocol, but run on monitor nodes and last until they are removed.

- Sources come from toolsets: on a node with a shell, the lines a command prints; a file or folder that changes; and any toolset that declares a watchable source (a device's sensor, a microcontroller's button). A source on another node is watched there and its events travel through the gateway (S8).
- **Lifetime:** at most 24 hours *(user, 2026-12-06)*, then it stops and the session is told; the model starts it again if it still needs it.
- Events are untrusted data (T6), batched when they arrive close together, and a monitor that sends too many is stopped.

**Tools.** *(user, 2026-12-06)* A built-in `timers` toolset (create, list, delete; named so on 2026-12-07, as Claude Code's `CronCreate`, `CronList`, and `CronDelete`, where it had set and cancel) and a `monitors` toolset (start), found with `tool_search` and called through `tool_use` (M6), so the core tool list stays as it is. *(user, 2026-12-07)* The `monitors` toolset's own stop and list were decided wrongly. `stop`, a core tool, is the general tool that stops every kind of background task, a session monitor among them. The `monitors` toolset lists nothing, as nothing in Claude Code lists its `Monitor`s: the character gets a monitor's id when it starts one and a notice when it ends, the ids are attached at compaction ([0003](0003-modules-entries-and-context-tools.md), 4.4), and should they be left out, `background_tasks_list` lists every kind of background task, with how long each has run. Timers keep `list`, as Claude Code keeps `CronList`: a reminder lasts up to 30 days, and the user may ask what is set ([0005](0005-tools-ledger-context-surgery-presets.md), 3.10). There is no sleep tool: the turn ends with `finish`, and a timer or monitor wakes the session.

## 3. At the gateway: routines

A **routine** is a saved prompt with one or more triggers, kept at the gateway for the account until the user removes it. It runs whether or not any device is on, and once per account however many nodes are running.

**Triggers.**

- **Schedule:** a cron expression in the user's time zone, or one moment. No minimum interval *(user, 2026-12-06)*.
- **Webhook** *(user, 2026-12-06: event triggers are webhooks only)*: a URL with its secret or token, shown once and replaceable, with filters. A source that pushes calls it (GitHub's pull requests, issues, releases, and pushes; any service with webhooks), as can a script, or a cloud monitor, a program on a monitor node that watches anything (3.4).

**Runs.** A run is a session started or continued from the saved prompt (3.2), and it archives itself when the work is done, as every session does. By default the run is a shared session in the gateway's harness, using the remote tools of the account's online nodes; the user may pin a routine to a node instead, and a run whose node is offline waits for it, up to a limit, and then fails with a notice. Optionally a routine hands its result to an existing session that accepts tasks (UI 4.12) instead of only keeping it in its own session.

**Trust** (T6, T7, as in Claude Code). The saved prompt is the run's assignment, because the user saved it. What the trigger brings (the webhook payload, the call's text) reaches the run wrapped and labeled as untrusted data, and the prompt must say what to do with it. *(user, 2026-12-06)* No action waits for approval ([product rule 11](../../.agents/memory/product-direction.md)): a run's tool calls pass the same automatic policy check as any session's (T7), and an action the policy refuses fails with its reason, which the run reports where the user will see it.

**Limits** (E7, product rule 4). Runs per hour per routine and per account, up to figures the operator sets *(user, 2026-12-06)*, with events beyond them dropped and counted; a daily spending limit per routine, low by default; contacting the user respects quiet hours and the limit on proactive contact. A routine created, changed, or deleted from a conversation shows an undo card (3.1).

**Where it shows.** A Routines screen in the desktop main window (and the user site): each routine with its triggers, next run, the last runs that open their sessions, Run now, Pause, and spending. A run's session is marked with its routine and trigger.

### 3.1 Creating routines from a conversation

*(user, 2026-12-06)* The harness has a tool that creates a routine for the user, so the user can say "collect the news for me every morning" in any session. Because it is seldom used, it is a hidden tool: a built-in `routines` toolset (create, list, update, pause, resume, run, delete) in the catalog, found with `tool_search` and called through `tool_use` (M6), as Claude Code loads `RemoteTrigger` through tool search. The fixed list of tool categories in the system prompt names scheduling, so the model knows to search for it.

- *(user, 2026-12-06)* Nothing in the toolset asks for approval. Create, update, and delete take effect at once and show an undo card with the whole routine (prompt, triggers, session mode, where it runs, and its spending limit), whose Undo reverses the change (T7, reserved decision 7).
- A run starts without the conversation that made it, from the saved prompt alone, and the tool's description says so, as a fact and not an instruction *(user, 2026-12-07: M1)*.
- *(user, 2026-12-06)* A session started by a routine cannot create routines, so that a routine cannot multiply itself (E7).
- The timers and monitors of section 2 are hidden the same way, in the `timers` and `monitors` toolsets.

### 3.2 New session each run, or one session reused

*(user, 2026-12-06)* The user chooses per routine:

- **New each run**, the default *(user, 2026-12-06)*. Every run starts a new session from the saved prompt. The runs are independent, and a run knows earlier ones only through memory (S3) and the archive. This suits a review of each pull request, and matches Claude Code and OpenClaw.
- **One session, reused** *(user, 2026-12-06)*. The first run creates the routine's session, and every later run is appended to it, so it knows what earlier runs found, as in ChatGPT's tasks made in a chat, Manus, and Perplexity. This suits a daily news digest that should not repeat yesterday's. Sessions here are short-lived too (S5): when the previous run's session has archived itself since, the next run carries it on from its archive summary, which keeps the context small and needs no cache that has long expired. The routine's screen shows the line as one history.

In either mode, runs of one routine never overlap: a firing that arrives while a run is still going waits for it, and firings beyond the routine's limit are dropped and counted.

### 3.3 How triggers fire

*The agent's design, approved by the user on 2026-12-06.* The user named this the hardest part: one gateway carries the triggers of a great many accounts, and simple periodic polling, a loop that wakes every so often to look for due work, both fires late and keeps the server busy when nothing is due. So nothing here wakes up to look. Time is held by timers that sleep until the next firing, outside events reach the gateway only as webhooks, and whatever must be watched is watched by monitors on other machines (3.4), so the work done is proportional to what fires, never to how many triggers exist. All of it runs on PostgreSQL and Redis alone (E4), from one process on the small server to many instances of the same binary.

**What the references do** (read 2026-12-06):

| Reference | How it fires | What NL takes |
|---|---|---|
| sub2api (`.ref/sub2api`, `6679025`), the operator's scheduled reports | A one-minute tick checks the cron expressions, under a Redis leader lock; a go-zero timing wheel ticks every second, even when empty | Adequate for a few operator jobs; this is the polling NL avoids |
| Kafka's request purgatory ([Confluent](https://www.confluent.io/blog/apache-kafka-purgatory-hierarchical-timing-wheels/)) | Hierarchical timing wheels: insert and cancel in constant time, and the thread wakes only when a bucket of timers is due, never on an empty tick | The timer structure |
| Airbnb's Dynein ([post](https://medium.com/airbnb-engineering/dynein-building-a-distributed-delayed-job-queueing-system-93ab10f05f99)), Dropbox's ATF ([post](https://dropbox.tech/infrastructure/asynchronous-task-scheduling-at-dropbox)) | Jobs spread over partitions that scheduler instances divide among themselves; the next time is stored with each job; at-least-once delivery with at most one copy running; Dynein's instances query for overdue jobs on every tick | Partitions, the stored next time, idempotent firing; not the tick |
| AWS EventBridge Scheduler ([flexible time windows](https://docs.aws.amazon.com/scheduler/latest/UserGuide/managing-schedule-flexible-time-windows.html)), Claude Code's session cron | A schedule may run anywhere in a window the user allows, which disperses invocations; Claude Code offsets each job by a fixed jitter | Spreading the firings set for one moment |
| Zapier ([triggers](https://docs.zapier.com/integrations/build/trigger), [deduplication](https://docs.zapier.com/integrations/build/deduplication)) | REST hooks, which subscribe a webhook through the source's API, or polling every 1 to 15 minutes by plan, deduplicated by item id within each Zap | Push through the source's API; any polling only inside cloud monitors (3.4); deduplicating by event key |
| WebSub ([W3C Recommendation](https://www.w3.org/TR/websub/)) | A feed names a hub; the subscriber registers a callback with a lease it must renew; the hub posts new content signed with the subscriber's secret | Left to cloud monitors' programs; inbound callbacks for them are a later addition (3.4) |
| PostgreSQL `NOTIFY` ([docs](https://www.postgresql.org/docs/current/sql-notify.html), [Recall.ai](https://www.recall.ai/blog/postgres-listen-notify-does-not-scale)) | Delivered to listeners at commit; identical payloads in one transaction fold into one; a commit that notified took a lock across the whole database, which serialized such commits under tens of thousands of writers until it was fixed upstream | A wake-up for rare changes, never one per event |

**The path of an event.** Source → intake → match → firing → run admission → run. Every step is woken by the step before it, and every step is bounded on its own.

**1. Time: a timer per partition, never a scan.**

- Routines are hashed into a fixed number of partitions, *proposal* 1024. Gateway instances divide the partitions by PostgreSQL session advisory locks, held on one dedicated connection: when an instance dies, its connection ends, its locks are released, and the others take its partitions over, with no lease timing to tune. On the small server one instance holds them all. The connection that holds the locks bypasses a transaction pooler.
- Each routine's next firing time is stored with it (`next_fire_at`, indexed). The owner of a partition holds the firings due within a horizon, *proposal* the next hour, in a hierarchical timing wheel in memory (tokio's timer is one), and the process sleeps until the earliest is due. Loading the next stretch of the horizon is one indexed range query per partition: work proportional to what is due, never to how many routines exist.
- A change reaches the owner at once: creating, changing, pausing, or deleting a routine commits with a `NOTIFY` naming its partition, and the owner updates its wheel. Changes are rare beside firings, so the notifying commits stay few. If the listening connection drops, the owner reloads its horizon when it reconnects, so a lost notification cannot lose a firing.
- A firing writes in one transaction: the firing itself, under a unique key of routine, trigger, and scheduled time, so that two owners during a takeover still write one; the routine's next `next_fire_at`; and the run request (a transactional outbox). The firings due in one instant go in one transaction.
- **Spreading.** Each routine gets a fixed offset derived from its id inside its time window, *proposal* up to one minute by default, as Claude Code's jitter does; the user may ask for the exact minute, or a wider window ("some time this morning"), as EventBridge allows. A million routines set for 9:00 become a steady stream rather than one spike.
- **Catch-up.** An instance that takes a partition over, or starts, first fires what is overdue there, found by one indexed query, once each by the missed-run rule below.
- Session timers of sessions kept at the gateway (microcontrollers' sessions, shared sessions, routine runs) live in the same wheels; a device session's timer is a local timer on its node.

**2. Outside events: webhooks only** *(user, 2026-12-06)*. The gateway never watches a source: it does not poll, hold a stream, or subscribe to a hub. Events reach it only as webhook calls, from three kinds of caller:

- a source that pushes by itself: GitHub's repository webhooks, or, on a deployment that registers a GitHub App, the app's one webhook URL, which receives the events of every installation; any service that can call a URL;
- a script or another service calling a routine's URL with its token;
- a cloud monitor (3.4): a program on a monitor node that watches anything and calls the gateway with what it sees.

**One delivery, every trigger that wants it.** The gateway keeps a registry of sources (a repository and its kind of event; a cloud monitor) and of the triggers subscribed to each, so one delivery fires every trigger that wants it, and a source's webhook is removed when its last trigger goes. A private repository's events reach its own account alone (S6).

**Intake is cheap and bounded.** A webhook is routed by the id in its URL, its signature is checked against a secret cached in memory, the raw event is written with its key, and the gateway answers within GitHub's 10 seconds; matching happens after. Size caps and per-source and per-account rate limits apply at the door, so an event costs the gateway one verified insert.

**3. Matching by index, never by scan.** An event looks up the triggers subscribed to its source and kind, then evaluates their filters, compiled once, with equality fields indexed so that a popular source checks only the candidates. Patterns use a regular expression engine that guarantees linear time (Rust's `regex`), with a size cap, so no filter can stall the gateway. Each event is recorded once per source under its key (a delivery id, an item id), and each matching trigger gets one firing, unique per trigger and event. No model is called on the way: filters are declarative (a field, an operator, a value) and never user code (T8), so a trigger costs no tokens until it matches, and whether an item is worth more than its filters can say is for the run to judge, which may end silently (M5). The run receives a short normalized event (for a pull request: repository, number, title, author, branches, labels, link), wrapped as untrusted data, rather than the source's payload of many kilobytes.

**4. Firing is cheap; running is metered.** A firing is a row; a run is a model session. Run admission is woken when firings commit (in the same process, or across instances by a Redis message that is only a hint; PostgreSQL holds the truth) and claims run requests with `FOR UPDATE SKIP LOCKED`:

- **Fair across accounts:** requests are taken round-robin by account, with a per-account limit on runs at once, *proposal* 2, so that one account's ten thousand firings never delay another account's one.
- **Within capacity:** a global limit per model binding, from the provider's rate limits and the gateway's capacity; routine runs yield to interactive sessions; the budgets are reserved at admission (0002).
- **Coalescing:** while a routine's run is queued and has not started, new firings of that routine join it instead of making another run, and the run receives them together. A burst becomes one run, by backpressure rather than a fixed window.
- **Shedding:** firings beyond a routine's hourly limit are dropped and counted; a run still queued past its deadline, *proposal* its window plus one hour, is recorded as missed.

**5. Storage that stays small.** Firings, events, and run requests are append-mostly and kept in tables partitioned by time and dropped by age, not deleted row by row, so the queue does not bloat PostgreSQL with dead rows. If a deployment outgrows PostgreSQL as its queue, adding a broker is a reserved decision (E4).

**6. When something fails.**

- An instance dies: its partitions are taken over and their overdue firings caught up (1).
- The gateway was down when a schedule came due: it fires once if the run is less than one interval late, and otherwise records it as missed; it never fires every missed time in a row.
- Webhooks missed while the gateway was down: monitor nodes keep their cloud monitors' events until the gateway acknowledges them (3.4); for GitHub's hooks the gateway, on its return, asks GitHub once for the deliveries that failed and has them sent again (GitHub's REST API lists and redelivers them).
- PostgreSQL is down: nothing fires and webhooks are answered with an error; Redis is down: runs are not admitted (0002), and firings wait.
- A source keeps failing (a revoked token, a deleted repository): after a few attempts its triggers pause and the user is told.
- Schedules are kept with an IANA time zone, and a time that daylight saving skips or repeats fires once.

**Credentials.** A source that needs an account (a GitHub token for the repositories) is a connection of the user's, stored in the gateway's vault (T3): usable, never shown again, and removed with the account. The gateway calls the source with it only to register the webhook when a trigger is made and to ask for missed deliveries after an outage; where the token cannot manage the repository's hooks, the gateway shows the webhook URL and secret for the user to add.

**Account quotas** bound what one account can make the gateway hold: routines, triggers, webhook events per hour, and cloud monitors (3.4), with numbers set in Stage 5.

**Targets** (*proposal*, measured in Stage 5 and then entered among the roadmap's budgets, E7):

- With nothing due and nothing arriving, the trigger service does no work: no timer fires and no query runs, whatever the number of routines.
- A schedule fires within one second of its spread time, and a webhook's event is matched within one second of its arrival (p99), on the small-server profile holding 100,000 routines.
- A partition taken over after its instance is killed fires its overdue firings within 10 seconds.
- Killing instances while firings are under way loses no firing and duplicates none (an automated test with a fake clock).

### 3.4 Cloud monitors

*(user, 2026-12-06)* Whatever has to be watched is watched away from the gateway, by **cloud monitors** (云监视任务) running on **monitor nodes** (云监视节点), which report what they see by calling the gateway's webhooks. A cloud monitor is not a fixed list of ways to watch: it is any program, usually written by the agent, used the way Claude Code's `Monitor` is, and that is what makes it the most flexible. The watching load falls on machines that can be added as needed, not on the gateway's server, and because it is distributed and metered, an operator can price it instead of giving server time away.

**What the references do** (read 2026-12-06):

| Reference | What it does | What NL takes |
|---|---|---|
| Claude Code's `Monitor` tool | Runs a command; each line it prints is an event, and lines within 200 ms arrive as one; a monitor that prints too much is stopped; its description tells the model to flush every line, survive transient failures, wait 30 seconds or more between calls to remote APIs, print only lines worth acting on, and catch failures as well as success, since silence looks like success | The event protocol, and the facts behind that advice in the tool's description, without the advice itself (M1) |
| Pipedream's event sources ([component API](https://pipedream.com/docs/components/contributing/api)) | User code that runs on Pipedream's servers on a timer, or on HTTP requests to a URL it is given, and emits events with an `id`; deduplication keeps the ids already seen (`unique`), the greatest (`greatest`), or the last (`last`); a key-value store keeps state between runs | Programs run on a timer as well as continuously; state kept between runs; event keys |
| Apify ([usage and resources](https://docs.apify.com/actors/running/usage-and-resources)) | Runs any program on its platform and meters it in compute units: 1 GB of memory for one hour, counted to the second | Metering to the second; but Apify charges the memory a run reserves for as long as it runs, and NL charges what a monitor actually uses |
| Cloudflare Workers ([pricing announcement](https://blog.cloudflare.com/workers-pricing-scale-to-zero/), 2023) | Bills processor time rather than duration, never the idle time a Worker spends waiting on the network or other I/O, and lets each Worker cap its processor time | Charging processor time actually spent, so a monitor asleep between checks costs next to nothing; a cap per monitor |
| Firecracker ([project](https://firecracker-microvm.github.io/)), under AWS Lambda | A microVM per workload, with a few MiB of overhead each and a boot in about 125 ms | A candidate sandbox on shared nodes |
| UptimeRobot, Superfeedr, Zapier ([pricing](https://uptimerobot.com/pricing.md), [Superfeedr](https://superfeedr.com/subscriber), [Zapier](https://help.zapier.com/hc/en-us/articles/8496244568589-How-Zap-triggers-work)) | Price watching by how many things are watched and how often: UptimeRobot 50 monitors at 5 minutes free and 60 to 15 seconds paid; Zapier 1 to 15 minutes by plan; Superfeedr by the peak number of feeds | Not taken: a flat price per interval tier ignores what a check costs. NL lets the interval follow need and the price follow the work |

**What a cloud monitor is.** A program, a shell command or a script, that watches anything its sandbox can reach: an API polled with conditional requests, a WebSocket or an IMAP IDLE connection held open, a feed, a page. It runs in one of two ways, which the agent chooses:

- **Periodic:** the node starts the program at each interval; it checks, prints what it found, and exits. Nothing runs between checks, so polling costs only the checks. This suits most sources.
- **Continuous:** the program runs until it is stopped, for sources that hold a connection open and push over it, or for a loop that checks and sleeps.

With metering by actual use (below), the choice is an economic one: a periodic program pays for a start at every check and holds nothing in between; a continuous one pays nothing for starts but holds its memory while it sleeps. `test` measures both, so the agent can pick the cheaper one for the interval it needs.

**Events,** the same protocol as session monitors, so a command tried in a session works in the cloud: each line on standard output is an event, and lines within 200 ms form one. A line that is a JSON object may give a `key`, so that the gateway fires once per key whatever is printed twice, a `summary`, and fields that triggers can filter on; any other line is plain text. Standard error is the monitor's log, kept for a short while for the agent and the user to read, and never an event.

**State.** Each cloud monitor has a small state directory, *proposal* 1 MB, that survives restarts and moves: the node saves it to the gateway after each periodic run, at checkpoints of a continuous one, and when it stops, and the node that takes the monitor over restores it, as Pipedream's sources keep their store. A state slightly behind costs at most an event printed twice, which its key makes harmless.

**The agent creates them.** A hidden `cloud_monitors` toolset (3.1), found with `tool_search`:

- `test` runs a program in a sandbox on a monitor node for up to a minute and returns its events, its log, and what it used: processor time per check, memory held, traffic, and how long a start took. The agent tries a program before saving it.
- `create` saves a program with its way of running (periodic with its interval, or continuous), its limits, and the routine trigger it feeds. *(user, 2026-12-06)* It asks for no approval, as the `routines` toolset does not: a microcontroller has no way to answer one, and a task the user gave must not stall on an approval and leave its routine unset. The cloud monitor takes effect at once and shows an undo card with the whole program, what it feeds, and its estimated cost per day, computed from what `test` measured, at the chosen interval and beside a few others, so that the user sees what a higher frequency would cost; its daily spending limit is the policy that bounds it (T7, reserved decision 7).
- `list`, `logs`, `update` (with an undo card, as `create`), `pause`, `resume`, `delete`.
- *(user, 2026-12-07: no tool's prompt sets a workflow, M1)* The tool's description states the facts behind the `Monitor` advice above, not the advice: each line a program prints is an event for the character, lines a program keeps in its buffer arrive late, a monitor that prints too much is stopped, a monitor ends when its program exits, and a failure the program does not print looks like silence. It also says what the sandbox image contains and what it cannot reach, and forbids putting credentials in a program.
- The usual flow is one request from the user ("tell me when this page changes"), and one undo card that shows the cloud monitor together with the routine it feeds. The Routines screen shows each program and lets the user edit it.

**Monitor nodes.** The `nl-node` binary in its monitor role: no harness and no model, only a supervisor of sandboxes, a timing wheel for the periodic programs, the metering, and the delivery of events. Two kinds:

- **Shared monitor nodes,** run by the operator, serve every account of the gateway. The host CLI enrolls one (`nl-gateway monitor add`) and gives it a monitor credential that allows only this: receiving the cloud monitors assigned to it, posting their events, saving their state, and reporting their usage. It reaches no account's other data, no model, and no key. *Proposal; the credential and what it allows is reserved decision 1.*
- **An account's own nodes** (a desktop, a home server) may run that account's cloud monitors, under their existing credential with that grant added. They cost the operator nothing and reach what only they can: the local network, or a site where the user is signed in on that machine. They run only while online, and the Routines screen says so.

**The sandbox** (T8; how tool processes are confined is settled in Stage 5, and this is its hardest case, since shared nodes run programs of many accounts side by side):

- Each cloud monitor runs alone in its sandbox, with no view of the node, of other monitors, or of the operator's network. *Proposal:* on shared nodes a microVM per monitor (Firecracker), or a gVisor container where microVMs are not available, booted from one standard image the operator provides (a shell, `curl`, `jq`, Python); on an account's own node, the operating system's sandbox.
- Each monitor has limits that protect the node: processor share, memory, state size, outgoing bandwidth, open connections, events per minute. They cap what it can use and are not what it is charged. A monitor that prints past its rate is stopped and the user told, as `Monitor` is.
- Outgoing traffic goes to the public internet only: no private or link-local addresses (the cloud metadata address among them) unless the operator allows them. Nothing can connect in; a program that needs a public callback, as a WebSub subscriber does, is a later addition.
- Shared nodes hold no user credentials (reserved decision 1). The program is stored at the gateway, which the operator can read (T1).
- The node restarts a continuous program that exits, with backoff; a program that keeps failing is paused and the user told.

**Placement and delivery.** The gateway places each cloud monitor on a shared node with room for it, packing by observed use under the limits, so that monitors asleep hold no processor capacity they do not use, and sends the node its assignments over the connection it keeps open (`nl-link`); no node asks the gateway for work on a timer. When a node's connection drops, its monitors move to other nodes after a grace, *proposal* 30 seconds, and start from their saved state. A node posts each event to the webhook of the trigger the monitor feeds, signed with its credential, and the gateway checks that this node runs that monitor. Delivery is at least once: the node keeps undelivered events on disk, within a bound, and retries until the gateway acknowledges them, so an outage of the gateway loses nothing, and event keys make a repeat harmless.

**Metering by actual use** *(user, 2026-12-06)*. A cloud monitor is charged for what it actually consumes, never for its limits or for time spent asleep. If every monitor cost the same per hour, everyone would check as often as allowed; when the cost follows the work, each monitor gets the frequency its need justifies, and a frequent check pays for being frequent. The node's host measures each sandbox from outside, so a program cannot under-report:

- **Processor time,** exactly, from the sandbox's cgroup: `cpu.stat` counts in microseconds everything its processes cost the host, a microVM's own threads included, and exists whether or not the cpu controller is enabled ([cgroup v2](https://docs.kernel.org/admin-guide/cgroup-v2.html)). A process asleep, or a guest whose processors are halted, adds nothing.
- **Memory held over time,** in MB-seconds, from the cgroup's `memory.current`, read by the host every few seconds, at an interval the operator sets *(user, 2026-12-06)*. A microVM's balloon device lets the guest hand freed memory back, so a monitor asleep holds only what it uses. A periodic monitor holds nothing between runs.
- **Traffic,** the bytes in and out of the sandbox's network interface.
- **Starts,** each start of a periodic program, which has a fixed cost (a boot, or a restore from a snapshot).
- **Events delivered, and state kept** (MB-days).

The node reports these per monitor to the gateway, a minute at a time, into the account's aggregate buckets beside its model usage (0002, section 7). The operator puts a price on each unit (a processor-second, a GB-second of memory, a GB of traffic, a start, an event, an MB-day of state) and sets the free allowance in the same units; NL ships the metering, the estimates, the quotas, and the screens, not a billing system. The Routines screen shows what each monitor used per day, measured, beside its estimate, and each monitor has a daily spending limit that pauses it when reached (E7).

*(user, 2026-12-06)* NL fixes none of these figures: the free allowance, the prices, and the measuring intervals are set by the operator when the service runs. For scale: a periodic check that uses 50 ms of processor time every 5 minutes is 288 starts and 14.4 processor-seconds a day; a continuous program that sleeps between checks and holds 20 MB is about 0.48 GB-hours a day and no starts. Cloud monitors on the account's own nodes are metered for the user to see, and cost the operator nothing.

**Where it shows.** The Routines screen shows each trigger's cloud monitor: its program, where it runs (shared, or which of the account's nodes), how it runs, its last run and last event, its log, and its usage; the usage screens show it beside model usage.

**Session monitors** (section 2) use the same event protocol, but belong to one session, run on that session's node, and stop after at most 24 hours.

## 4. Where it lands

- Stage 3: timers, with the harness. Monitors on the built-in shell and file sources come with those toolsets.
- Stage 5: routines (schedules and webhooks), cloud monitors and monitor nodes with their sandbox and metering, the `cloud_monitors` toolset, session monitors on remote sources, and the Routines screen; this replaces the roadmap's "routines as data" with this design.
- Stage 2 needs nothing new; the webhook routes and the monitor intake come in Stage 5, as routes without a login that check a signature or a monitor credential (T5).

## 5. Decisions

Approved by the user on 2026-12-06. The user's amendments, made in the text above:

- Session timers are Claude Code's design: up to 30 days and 50 per session. Auto archiving exists to save tokens, so an idle session archives even with timers pending, and a timer that fires afterwards carries the session on from its archive summary.
- Session monitors last at most 24 hours.
- Timers and monitors are hidden built-in toolsets, and there is no sleep tool.
- Routines have no minimum interval.
- Nothing asks for approval: the `routines` and `cloud_monitors` toolsets create, update, and delete at once and show an undo card. A microcontroller has no way to answer an approval, and a task the user gave must not stall on one.
- One session reused through archive summaries (3.2), and how triggers fire (3.3), as proposed.
- Cloud monitors as designed (3.4), metered by actual use; their figures (the free allowance, the prices, the memory reading interval) are set by the operator, not fixed in NL.
- Names: timer (定时器), session monitor (监视器), monitor node (云监视节点), routine (定时任务), cloud monitor (云监视任务).

Also approved on 2026-12-06, after the agent proposed them: monitors follow the timers' rule (a running monitor does not keep its session from archiving, and an event that arrives afterwards carries the session on); the user's End session cancels a session's timers and monitors, and Auto archiving does not; run limits per routine and per account are figures the operator sets; a session started by a routine cannot create routines (3.1).

Amended by the user on 2026-12-07: no tool's prompt contains a workflow requirement (M1), so the monitor and routine tools' descriptions state facts in place of advice (sections 1, 3.1, and 3.4). Later the same day the user amended section 2: the `monitors` toolset has no stop and no list of its own, since `stop`, a core tool, stops every kind of background task and one tool lists them all ([0005](0005-tools-ledger-context-surgery-presets.md), 3.10). The user also approved the agent's names: `timers` has create, list, and delete, and `routines` has create, list, update, pause, resume, run, and delete ([0005](0005-tools-ledger-context-surgery-presets.md), 3.11).
