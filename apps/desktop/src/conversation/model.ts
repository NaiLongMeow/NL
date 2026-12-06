/**
 * What the session screen shows, as plain data (UI design note, section 4).
 *
 * A session's conversation is a list of blocks in the order they happened.
 * Each block is one kind of thing from section 4.2 of the note: the user's
 * messages, the character's messages (the message tool, M5), working text,
 * thinking, tool calls, questions, dispatched and received tasks,
 * and markers. Screens only render blocks; a `SessionSource` (source.ts)
 * supplies them. In Stage 1 the source is a scripted fake; Stage 3 builds
 * blocks from the harness's events.
 *
 * The blocks are the path from the session's first checkpoint to its head
 * (sections 4.15 and 4.16): a rewind leaves later blocks out of the list but
 * keeps them in the record, a versions row marks where the path forks, and
 * a rewound marker ends the list while later blocks wait to be restored.
 */

export type ToolStatus = "running" | "done" | "failed" | "cancelled" | "offline";

/** The fixed categories of tools, each with its own icon (note, section 3). */
export type ToolCategory = "web" | "files" | "memory" | "messages" | "booking" | "device" | "task" | "other";

/**
 * How a tool is named on screen (note, section 4.4): `Toolset.Tool(arg)`,
 * with `Remote(device)` in front of a tool on another device and
 * `MCP(server)` in front of a raw MCP tool, which keeps its own name.
 */
export interface ToolName {
  /** The toolset's display name, such as "Web". Absent for core tools and raw MCP tools. */
  toolset?: string;
  /** The tool's display name, such as "Search", or an MCP tool's own name. */
  tool: string;
  /** The device a remote tool runs on, by its node id, such as "desktop3". */
  remote?: string;
  /** The MCP server of a raw MCP tool, such as "github". */
  mcp?: string;
  /** The key argument, shown in parentheses: a query, a path, a recipient. */
  argument?: string;
}

export interface ToolCall {
  id: string;
  name: ToolName;
  category: ToolCategory;
  status: ToolStatus;
  /** A short result after the name, such as "6 results". */
  summary?: string;
  /** Why the call failed, shown in the row. */
  failure?: string;
  durationMs?: number;
  /** The output passed the output threshold (M7): the model saw only part of it. */
  cut?: boolean;
  /** Short previews shown when the row is expanded. */
  input?: string;
  output?: string;
  device: string;
  /** When the call started, as clock time for the detail panel. */
  startedAt: string;
}

/**
 * A question the character asks the user with the question tool, `ask`
 * (note, section 4.13). The turn waits for the answer. The character picks
 * the form that fits the question; a form is only how the question is
 * shown, since the user can always answer in their own words instead
 * (Something else, the composer, or the pet's input) or skip it.
 *
 * Everything a question holds is in the character's words, in the user's
 * language: the question, its options, hints, and labels.
 */
export type QuestionRequest = { id: string; answer?: QuestionAnswer } & QuestionForm;

/** The forms of a question (note, section 4.13), told apart by `form`. */
export type QuestionForm = ChoiceQuestion | TextQuestion | EitherQuestion | ConfirmQuestion | ScaleQuestion | TimeQuestion | SeveralQuestion;

/** The forms a question inside Several can take: all but Confirm and Several. */
export type PartQuestion = ChoiceQuestion | TextQuestion | EitherQuestion | ScaleQuestion | TimeQuestion;

/** One of a few answers the character can name, picked from rows. */
export interface ChoiceQuestion {
  form: "choice";
  /** The question. */
  text: string;
  /** 2 to 6 options. The last row, Something else, is the card's own. */
  options: ChoiceOption[];
  /** The user may pick more than one option. */
  multiple?: boolean;
}

export interface ChoiceOption {
  label: string;
  /** A line under the label. */
  detail?: string;
  /** A small picture before the label, such as a photo to choose from: a URL the view can show, of a file of the session. */
  image?: string;
}

/** An answer that can only be the user's own words, typed in a box. */
export interface TextQuestion {
  form: "text";
  text: string;
  /** The character expects more than a line: the box has several lines. */
  long?: boolean;
  /** A hint inside the empty box, in the character's words. */
  hint?: string;
}

/** One of exactly two answers the character names, such as "Saturday" or "Sunday". */
export interface EitherQuestion {
  form: "either";
  text: string;
  choices: [string, string];
}

/**
 * Whether the character may go ahead with one action of its own. It asks
 * only when it chooses to, from what it knows of the user's habits (note,
 * section 4.5): nothing in the harness requires the question, waits for it
 * but the character itself, or turns its answer into a permission (product
 * rule 11). Its title line takes the place of the question: "Dafeiyu wants
 * to {action} on {device}".
 */
export interface ConfirmQuestion {
  form: "confirm";
  /** What the character wants to do, in its words, such as "book a bus ticket". */
  action: string;
  /** The display name of the device the action runs on. */
  device: string;
  /** Why it asks, in its words. */
  reason?: string;
  /** The tool call it means to make, as text, shown on request. */
  arguments?: string;
}

/** A rating or a feeling, as a row of buttons from `from` to `to`. */
export interface ScaleQuestion {
  form: "scale";
  text: string;
  /** 0 or 1. */
  from: 0 | 1;
  /** At most `from` + 10. */
  to: number;
  /** Faces instead of numbers, for a mood; only for a scale of 1 to 5. */
  faces?: boolean;
  /** The character's words under the lowest and the highest button, such as "Exhausted" and "Full of energy". */
  low?: string;
  high?: string;
}

/** What a Time question asks for. */
export type TimePick = "date" | "time" | "datetime";

/** A date, a time, or both, with up to four quick picks the character suggests. */
export interface TimeQuestion {
  form: "time";
  text: string;
  pick: TimePick;
  /** Up to 4 chips that answer in one click; `value` is in the answer's format (`TimeAnswer`). */
  suggestions?: { label: string; value: string }[];
}

/** A few small, related questions in one card, each under a short label. */
export interface SeveralQuestion {
  form: "several";
  /** What the questions are for, such as "Before I plan the trip…". */
  text: string;
  /** Up to 4 questions. */
  questions: { label: string; question: PartQuestion }[];
}

/**
 * How the user answered (note, section 4.13). The answer goes back to the
 * character as the tool's result, saying how it was given, so the kinds
 * stay apart: options picked, the user's own words, a text typed in a Text
 * question's box, and so on.
 */
export type QuestionAnswer = PartAnswer | ConfirmAnswer | SeveralAnswer | WordsAnswer | { skipped: true };

/** The answers a question inside Several can have. */
export type PartAnswer = ChoiceAnswer | TextAnswer | EitherAnswer | ScaleAnswer | TimeAnswer;

/** The options picked, with the user's own words when they used Something else too. */
export interface ChoiceAnswer {
  choices: string[];
  other?: string;
}

/** What the user typed in a Text question's box. */
export interface TextAnswer {
  text: string;
}

/** One of Either's two answers. */
export interface EitherAnswer {
  either: string;
}

/**
 * Confirm's answer: go ahead, or not now. `dontAskAgain` is the box "Don't
 * ask me about this again", which goes to the character with the answer;
 * the character decides whether to remember it (note, section 4.13).
 */
export interface ConfirmAnswer {
  confirm: "go" | "not-now";
  dontAskAgain: boolean;
}

/** The value picked on a Scale. */
export interface ScaleAnswer {
  scale: number;
}

/**
 * A time, as timers and routines need it (design 0004): ISO 8601, as
 * `YYYY-MM-DD` for a date, `HH:MM` for a time, and `YYYY-MM-DDTHH:MM` with
 * the UTC offset, such as `2026-12-08T21:00+08:00`, for both; and the user's
 * IANA time zone, such as `Asia/Shanghai`.
 */
export interface TimeAnswer {
  time: string;
  zone: string;
}

/** The answers of Several, one per question in order; null for a question left blank, which counts as skipped. */
export interface SeveralAnswer {
  parts: (PartAnswer | null)[];
}

/** The user's own words in place of the form: from Something else, or sent from the composer or the pet. */
export interface WordsAnswer {
  words: string;
}

/** A block quoted in the user's message (note, section 4.15): who wrote it and its text. */
export interface Quote {
  from: "user" | "character";
  text: string;
}

/** The two kinds of session (note, section 4.10). */
export type SessionKind = "shared" | "device";

/** A link to another session, such as the one a dispatched task came from. */
export interface SessionLink {
  id: string;
  title: string;
  /** The session has been archived since; the link opens its summary. */
  archived?: boolean;
}

/** Where a dispatched task stands (note, section 4.12). */
export type DispatchStatus = "queued" | "running" | "question" | "device" | "done" | "failed";

/** One row of a dispatch card: a task and the session it went to. */
export interface DispatchedTask {
  id: string;
  /** A short title, in the dispatcher's words. */
  title: string;
  /** The session running it; absent when the dispatching session kept the task itself. */
  session?: SessionLink & {
    /** The harness started this session for the task. */
    created: boolean;
    kind: SessionKind;
    /** The device of a device session, by its display name. */
    device?: string;
  };
  status: DispatchStatus;
  /** A short result, or why it failed, once there is one. */
  note?: string;
}

export type Block =
  | { kind: "user"; id: string; text: string; time: string; pending?: boolean; quote?: Quote }
  | { kind: "message"; id: string; text: string; time: string; streaming?: boolean }
  | { kind: "working"; id: string; text: string }
  | { kind: "thinking"; id: string; seconds: number }
  /** A tool call; the block's id is the call's id. */
  | { kind: "tool"; id: string; call: ToolCall }
  | { kind: "question"; id: string; question: QuestionRequest }
  | { kind: "dispatch"; id: string; tasks: DispatchedTask[] }
  | { kind: "received"; id: string; text: string; from: SessionLink }
  | { kind: "remembered"; id: string; text: string }
  | { kind: "notice"; id: string; text: string }
  | { kind: "summarized"; id: string }
  | { kind: "error"; id: string; reason: string }
  | { kind: "break"; id: string }
  /** The session was ended by the user, or archived itself after being idle (note, section 4.11). */
  | { kind: "archived"; id: string; reason: "ended" | "idle"; idleMinutes?: number }
  /**
   * The path went more than one way from the checkpoint `fork` ("" before
   * the first block), and this is way `index` of `count`, counted from 0 in
   * the order they began (note, section 4.16). It stands before the first
   * block of that way.
   */
  | { kind: "versions"; id: string; fork: string; index: number; count: number }
  /** The session was rewound here, and what came after waits to be restored (note, section 4.16). */
  | { kind: "rewound"; id: string };

/** Three or more tool calls in a row fold into one group (note, section 4.4). */
export type ShownBlock = Block | { kind: "tools"; id: string; calls: ToolCall[] };

export type View = "full" | "chat";

/** What the character is doing right now, for the working indicator (note, section 4.7). */
export interface Activity {
  /** The tool running, if any; otherwise the character is thinking. */
  tool?: ToolCall;
  /** Localized activity text from the tool's manifest, such as "Searching the web…". */
  text?: string;
}

export interface Conversation {
  id: string;
  title: string;
  kind: SessionKind;
  /** The device a device session belongs to and runs on, by its display name. */
  device?: string;
  /** The session a dispatched task came from, for a session the harness started for it. */
  from?: SessionLink;
  /** The session this one branched from, or carried on from a summary of (note, section 4.15). */
  origin?: { kind: "branch" | "carry"; session: SessionLink };
  /** Other sessions may dispatch tasks to this one (note, section 4.10). */
  acceptsTasks: boolean;
  /** Ended or archived: the conversation is read-only and can be carried on. */
  archived?: boolean;
  character: { name: string };
  blocks: Block[];
  /** Set while a turn runs. */
  activity?: Activity;
  /** The turn waits for the session's device to come online. */
  waitsForDevice?: boolean;
  /** How full the context is, 0 to 1. */
  contextUsed: number;
}

/** Blocks shown in chat view; everything else appears only in full view (note, section 4.2). */
const CHAT_VIEW_KINDS: ReadonlySet<Block["kind"]> = new Set([
  "user",
  "message",
  "question",
  "dispatch",
  "received",
  "remembered",
  "error",
  "break",
  "archived",
  "versions",
  "rewound",
]);

/**
 * The blocks to render for a view. Chat view keeps what a chat app shows:
 * both sides' messages, questions, dispatched and received tasks,
 * a few tips, and the rows that say where the path forks or was rewound. Full view shows everything, with runs of three or more tool calls
 * folded into a group.
 */
export function shownBlocks(blocks: readonly Block[], view: View): ShownBlock[] {
  if (view === "chat") return blocks.filter((block) => CHAT_VIEW_KINDS.has(block.kind));
  const shown: ShownBlock[] = [];
  let run: ToolCall[] = [];
  const flush = () => {
    if (run.length >= 3) shown.push({ kind: "tools", id: `tools-${run[0]!.id}`, calls: run });
    else for (const call of run) shown.push({ kind: "tool", id: call.id, call });
    run = [];
  };
  for (const block of blocks) {
    if (block.kind === "tool") {
      run.push(block.call);
      continue;
    }
    flush();
    shown.push(block);
  }
  flush();
  return shown;
}

/** A tool's display name with its key argument, such as `Remote(desktop3).Docs.Read(hello.md)`. */
export function toolDisplayName(name: ToolName): string {
  const parts: string[] = [];
  if (name.remote) parts.push(`Remote(${name.remote})`);
  if (name.mcp) parts.push(`MCP(${name.mcp})`);
  if (name.toolset) parts.push(name.toolset);
  parts.push(name.tool);
  const base = parts.join(".");
  return name.argument === undefined ? base : `${base}(${name.argument})`;
}

/** Messages from the same side in a row share one avatar, as in a chat app. */
export function startsGroup(blocks: readonly ShownBlock[], index: number): boolean {
  const block = blocks[index];
  const previous = blocks[index - 1];
  if (!block || block.kind !== "message") return true;
  return !previous || previous.kind !== "message";
}

/** How many dispatched tasks are in each status, for the dispatch card's header. */
export function countByStatus(tasks: readonly DispatchedTask[]): Partial<Record<DispatchStatus, number>> {
  const counts: Partial<Record<DispatchStatus, number>> = {};
  for (const task of tasks) counts[task.status] = (counts[task.status] ?? 0) + 1;
  return counts;
}

/**
 * What the character is doing in a session, which its avatar shows and the
 * sidebar names (note, sections 5 and 10). A question waiting for the user comes
 * first, then a device that is offline, then a running turn.
 */
export type CharacterState = "idle" | "working" | "question" | "device";

export function characterState(conversation: Conversation): CharacterState {
  if (conversation.archived) return "idle";
  if (pendingQuestion(conversation)) return "question";
  if (conversation.waitsForDevice) return "device";
  if (conversation.activity) return "working";
  return "idle";
}

/** The question the session waits to have answered, if any. */
export function pendingQuestion(conversation: Conversation): QuestionRequest | undefined {
  for (const block of conversation.blocks) if (block.kind === "question" && !block.question.answer) return block.question;
  return undefined;
}

/** The user's IANA time zone, which a time answer carries. */
export function timeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const two = (value: number) => String(value).padStart(2, "0");

/**
 * A local date and time, `YYYY-MM-DDTHH:MM` as a datetime-local input gives
 * it, with the UTC offset it has in the user's time zone on that day, such
 * as `2026-12-08T21:00+08:00`: the offset can differ from today's across a
 * change of daylight saving time.
 */
export function withOffset(local: string): string {
  const minutes = -new Date(local).getTimezoneOffset();
  const sign = minutes < 0 ? "-" : "+";
  const size = Math.abs(minutes);
  return `${local.slice(0, 16)}${sign}${two(Math.floor(size / 60))}:${two(size % 60)}`;
}

/** `date` as a local `YYYY-MM-DDTHH:MM`, without an offset. */
export function localDateTime(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}
