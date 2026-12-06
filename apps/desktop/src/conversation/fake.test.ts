import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAKE_CACHE_MINUTES, FAKE_REPLY_DELAY_MS, createFakeSource } from "./fake";
import { formatTime } from "./format";
import { AUTO_MARGIN } from "./idleLimit";
import { pendingQuestion, type QuestionAnswer, type QuestionRequest } from "./model";

/** What Auto, the default, comes to for the fake's sessions. */
const AUTO_IDLE = FAKE_CACHE_MINUTES - AUTO_MARGIN;
import type { SessionSource } from "./source";

describe("createFakeSource", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens every live and archived session it lists, in both languages", () => {
    for (const locale of ["en", "zh-CN"] as const) {
      const source = createFakeSource(locale);
      expect(source.list().length).toBeGreaterThan(0);
      for (const summary of source.list()) {
        expect(source.conversation(summary.id)?.title).toBe(summary.title);
      }
      for (const item of source.archive()) {
        expect(source.conversation(item.id)).toMatchObject({ title: item.title, archived: true });
      }
    }
  });

  it("keeps snapshots stable until something changes, as useSyncExternalStore needs", () => {
    const source = createFakeSource("en");
    expect(source.conversation("presentation")).toBe(source.conversation("presentation"));
    expect(source.conversation("gift")).toBe(source.conversation("gift"));
    expect(source.list()).toBe(source.list());
    expect(source.devices()).toBe(source.devices());
    expect(source.archive()).toBe(source.archive());
  });

  it("puts every device session under a device it knows, and shared sessions under none", () => {
    const source = createFakeSource("en");
    const devices = new Set(source.devices().map((device) => device.id));
    for (const item of source.list()) {
      if (item.kind === "device") expect(devices.has(item.deviceId!)).toBe(true);
      else expect(item.deviceId).toBeUndefined();
    }
    expect(source.devices().filter((device) => device.self)).toHaveLength(1);
  });

  it("dispatches tasks to existing and new sessions that exist, and marks where they came from", () => {
    const source = createFakeSource("en");
    const dispatch = source.conversation("errands")!.blocks.find((block) => block.kind === "dispatch");
    expect(dispatch?.kind).toBe("dispatch");
    if (dispatch?.kind !== "dispatch") return;
    const live = new Set(source.list().map((item) => item.id));
    for (const task of dispatch.tasks) {
      if (!task.session) continue;
      expect(live.has(task.session.id), task.session.id).toBe(true);
      const received = source.conversation(task.session.id)!.blocks.some(
        (block) => block.kind === "received" && block.from.id === "errands",
      );
      expect(received, task.session.id).toBe(true);
      // A session the harness started for the task names the dispatcher; an existing one does not.
      expect(source.conversation(task.session.id)!.from?.id === "errands").toBe(task.session.created);
    }
  });

  it("derives each session's status: working, waiting for an answer or a device, or idle with a countdown", () => {
    const source = createFakeSource("en");
    const status = (id: string) => source.list().find((item) => item.id === id)?.status;
    expect(status("downloads")).toMatchObject({ kind: "working" });
    expect(status("hike")).toEqual({ kind: "idle", archivesInMinutes: AUTO_IDLE });
    expect(status("photos")).toEqual({ kind: "question" });
    expect(status("mia")).toEqual({ kind: "device" });
    expect(status("errands")).toEqual({ kind: "idle", archivesInMinutes: AUTO_IDLE - 4 });
    source.setIdleLimit(10);
    expect(status("errands")).toEqual({ kind: "idle", archivesInMinutes: 6 });
    // A session idle longer than a new, shorter limit archives within a minute, never in the past.
    expect(status("presentation")).toEqual({ kind: "idle", archivesInMinutes: 1 });
  });

  it("starts a turn when the user sends while the character is idle, then replies, resetting the idle time", () => {
    const source = createFakeSource("en");
    const listener = vi.fn();
    source.subscribe(listener);
    source.send("presentation", "Hello");
    const sent = source.conversation("presentation")!;
    expect(sent.blocks.at(-1)).toMatchObject({ kind: "user", text: "Hello", pending: false });
    expect(sent.activity).toBeDefined();
    vi.advanceTimersByTime(FAKE_REPLY_DELAY_MS);
    const replied = source.conversation("presentation")!;
    expect(replied.activity).toBeUndefined();
    expect(replied.blocks.at(-1)?.kind).toBe("message");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(source.list().find((item) => item.id === "presentation")?.status).toEqual({
      kind: "idle",
      archivesInMinutes: AUTO_IDLE,
    });
  });

  it("lets a message sent during a turn cut in at the next step", () => {
    const source = createFakeSource("en");
    source.send("downloads", "Sort the archives too");
    expect(source.conversation("downloads")!.blocks.at(-1)).toMatchObject({ kind: "user", pending: true });
  });

  it("finishes the bus booking and tells the user which seat was booked", () => {
    for (const [locale, reply] of [
      ["en", "Done: one seat on the 8:30 bus on Saturday."],
      ["zh-CN", "订好了：周六 8:30 那班车的一个座位。"],
    ] as const) {
      const hike = createFakeSource(locale).conversation("hike")!;
      expect(hike.blocks.slice(-2)).toMatchObject([
        { kind: "tool", call: { name: { toolset: "Bus", tool: "Book" }, status: "done" } },
        { kind: "message", text: reply },
      ]);
      expect(hike.activity).toBeUndefined();
    }
  });

  it("records the answer to a question, picked or skipped, and continues the turn", () => {
    for (const answer of [{ choices: ["Into a folder named Undated"] }, { skipped: true as const }]) {
      const source = createFakeSource("en");
      source.answerQuestion("photos", "q1", answer);
      const question = source.conversation("photos")!.blocks.find((block) => block.kind === "question");
      expect(question?.kind === "question" && question.question.answer).toEqual(answer);
      expect(source.list().find((item) => item.id === "photos")?.status.kind).toBe("working");
      vi.advanceTimersByTime(FAKE_REPLY_DELAY_MS);
      const reply = source.conversation("photos")!.blocks.at(-1);
      expect(reply?.kind).toBe("message");
      if ("choices" in answer) expect(reply?.kind === "message" && reply.text).toContain("Into a folder named Undated");
      expect(source.list().find((item) => item.id === "photos")?.status.kind).toBe("idle");
    }
  });

  it("takes a message sent while a question waits as its answer, in the user's own words", () => {
    const source = createFakeSource("en");
    source.send("photos", "Put them in 2026/Unknown");
    const blocks = source.conversation("photos")!.blocks;
    const question = blocks.find((block) => block.kind === "question");
    expect(question?.kind === "question" && question.question.answer).toEqual({ words: "Put them in 2026/Unknown" });
    expect(blocks.at(-1)).toMatchObject({ kind: "user", text: "Put them in 2026/Unknown" });
    expect(blocks.at(-1)).not.toMatchObject({ pending: true });
  });

  it("stops the turn and cancels tool calls still running", () => {
    const source = createFakeSource("en");
    source.stop("downloads");
    const stopped = source.conversation("downloads")!;
    expect(stopped.activity).toBeUndefined();
    expect(stopped.blocks.some((block) => block.kind === "tool" && block.call.status === "running")).toBe(false);
  });

  it("switches whether a session accepts tasks", () => {
    const source = createFakeSource("en");
    expect(source.conversation("presentation")!.acceptsTasks).toBe(false);
    source.setAcceptsTasks("presentation", true);
    expect(source.conversation("presentation")!.acceptsTasks).toBe(true);
    expect(source.list().find((item) => item.id === "presentation")?.acceptsTasks).toBe(true);
  });

  it("ends a session at once: it leaves the live list, reads as archived, and heads the archive", () => {
    const source = createFakeSource("en");
    source.end("errands");
    expect(source.list().some((item) => item.id === "errands")).toBe(false);
    expect(source.conversation("errands")).toMatchObject({ archived: true });
    expect(source.conversation("errands")!.blocks.at(-1)).toMatchObject({ kind: "archived", reason: "ended" });
    expect(source.archive()[0]).toMatchObject({ id: "errands", reason: "ended" });
    // Its dispatched tasks keep running in their own sessions.
    expect(source.list().find((item) => item.id === "downloads")?.status.kind).toBe("working");
  });

  it("starts shared and device sessions, and carries on from a summary", () => {
    const source = createFakeSource("en");
    const shared = source.start("shared");
    const device = source.start("device");
    expect(source.list().find((item) => item.id === shared)).toMatchObject({ kind: "shared", acceptsTasks: true });
    expect(source.list().find((item) => item.id === device)).toMatchObject({ kind: "device", deviceId: "laptop" });
    const carried = source.carryOn("gift");
    expect(source.conversation(carried)).toMatchObject({
      title: "Birthday gift ideas",
      kind: "shared",
      origin: { kind: "carry", session: { id: "gift", archived: true } },
    });
    expect(source.conversation(carried)!.blocks[0]).toMatchObject({ kind: "summarized" });
  });
});

describe("checkpoints and rewinding (note, sections 4.15 and 4.16)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const ids = (source: SessionSource, id: string) =>
    source.conversation(id)!.blocks.map((block) => (block.kind === "versions" ? `v${block.index + 1}/${block.count}` : block.id));

  it("rewinds to before a block's whole step, and restores what came after", () => {
    const source = createFakeSource("en");
    const before = ids(source, "hike");
    // t2 was one of three calls in one response: the rewind goes to before that response.
    source.rewind("hike", "t2");
    expect(ids(source, "hike")).toEqual(["s1", "u1", "rewound-u1"]);
    const rewound = source.conversation("hike")!;
    expect(rewound.activity).toBeUndefined();
    expect(source.list().find((item) => item.id === "hike")?.status.kind).toBe("idle");
    source.restore("hike");
    expect(ids(source, "hike")).toEqual(before);
  });

  it("rewinds a running turn after stopping it, so that its reply never arrives", () => {
    const source = createFakeSource("en");
    source.send("presentation", "One more thing");
    const sent = source.conversation("presentation")!.blocks.at(-1)!;
    source.rewind("presentation", sent.id);
    expect(source.conversation("presentation")!.activity).toBeUndefined();
    vi.advanceTimersByTime(FAKE_REPLY_DELAY_MS);
    expect(ids(source, "presentation")).toEqual(["c1", "c2", "c3", "c4", "c5", "c6", "c7", "b1", `rewound-b1`]);
  });

  it("edits the user's message as a second way from its checkpoint, and shows either way", () => {
    const source = createFakeSource("en");
    source.edit("presentation", "c3", "Tired, and a bit nervous about tomorrow.");
    expect(ids(source, "presentation").slice(0, 3)).toEqual(["c1", "c2", "v2/2"]);
    expect(source.conversation("presentation")!.blocks[3]).toMatchObject({ kind: "user", text: "Tired, and a bit nervous about tomorrow." });
    expect(source.conversation("presentation")!.activity).toBeDefined();
    vi.advanceTimersByTime(FAKE_REPLY_DELAY_MS);
    expect(source.conversation("presentation")!.blocks.at(-1)?.kind).toBe("message");

    source.showVersion("presentation", "c2", 0);
    expect(ids(source, "presentation")).toEqual(["c1", "c2", "v1/2", "c3", "c4", "c5", "c6", "c7", "b1"]);
    source.showVersion("presentation", "c2", 1);
    const second = source.conversation("presentation")!.blocks;
    expect(ids(source, "presentation").slice(0, 3)).toEqual(["c1", "c2", "v2/2"]);
    expect(second.slice(3).map((block) => block.kind)).toEqual(["user", "message"]);
  });

  it("keeps a quote with the message that carries it, and through an edit", () => {
    const source = createFakeSource("en");
    const quote = { from: "character" as const, text: "Want to treat yourself tonight?" };
    source.send("presentation", "Yes, let's do it", quote);
    const sent = source.conversation("presentation")!.blocks.at(-1)!;
    expect(sent).toMatchObject({ kind: "user", quote });
    source.edit("presentation", sent.id, "Yes, ramen it is");
    expect(source.conversation("presentation")!.blocks.at(-1)).toMatchObject({ kind: "user", text: "Yes, ramen it is", quote });
  });

  it("branches a session with a copy of its conversation, and leaves the session as it is", () => {
    const source = createFakeSource("en");
    const before = source.conversation("presentation");
    const branch = source.branch("presentation");
    expect(source.conversation(branch)).toMatchObject({
      title: "Presentation day (branch)",
      kind: "device",
      origin: { kind: "branch", session: { id: "presentation", title: "Presentation day" } },
    });
    expect(source.conversation(branch)!.blocks).toEqual(before!.blocks);
    expect(source.list().find((item) => item.id === branch)).toMatchObject({ deviceId: "laptop" });
    source.send(branch, "Only in the branch");
    expect(source.conversation("presentation")).toBe(before);
  });

  it("branches a session in the middle of a turn at the checkpoint before the unfinished step", () => {
    const source = createFakeSource("en");
    const branch = source.branch("photos");
    // The branch includes the completed file move but not the unanswered question.
    expect(ids(source, branch).at(-1)).toBe("p-t2");
    expect(source.conversation(branch)!.activity).toBeUndefined();
    // Still so once a rewind has stopped the turn and a restore brought the waiting step back.
    source.rewind("photos", "p-t2");
    source.restore("photos");
    expect(source.conversation("photos")!.activity).toBeUndefined();
    expect(ids(source, source.branch("photos")).at(-1)).toBe("p-t2");
  });

  it("branches after the booking reply and rewinds the booking call with its working text", () => {
    const source = createFakeSource("en");
    const booked = source.conversation("hike")!.blocks;
    expect(source.conversation(source.branch("hike"))!.blocks).toEqual(booked);
    source.rewind("hike", "m3");
    expect(ids(source, "hike").slice(-2)).toEqual(["t5", "rewound-t5"]);
    // The booking call's step began once the user said go ahead, with the memory and the working text.
    source.rewind("hike", "t5");
    expect(ids(source, "hike").slice(-2)).toEqual(["h-q", "rewound-h-q"]);
    source.restore("hike");
    expect(source.conversation("hike")!.blocks).toEqual(booked);
  });

  it("carries on from a live session's summary, and leaves the session live and as it was", () => {
    const source = createFakeSource("en");
    const before = source.conversation("presentation");
    const carried = source.carryOn("presentation");
    expect(source.conversation(carried)).toMatchObject({
      title: "Presentation day",
      origin: { kind: "carry", session: { id: "presentation" } },
    });
    expect(source.conversation(carried)!.blocks.map((block) => block.kind)).toEqual(["summarized"]);
    expect(source.conversation("presentation")).toBe(before);
    expect(source.list().some((item) => item.id === "presentation")).toBe(true);
  });

  it("summarizes a session now, except during a turn", () => {
    const source = createFakeSource("en");
    source.compact("presentation");
    expect(source.conversation("presentation")!.blocks.at(-1)?.kind).toBe("summarized");
    expect(source.conversation("presentation")!.contextUsed).toBeLessThan(0.18);
    const photos = source.conversation("photos");
    source.compact("photos");
    expect(source.conversation("photos")).toBe(photos);
    // A turn stopped while its question waits is still unfinished.
    source.stop("photos");
    const stopped = source.conversation("photos");
    source.compact("photos");
    expect(source.conversation("photos")).toBe(stopped);
  });

  it("renames a session, ignoring an empty title", () => {
    const source = createFakeSource("en");
    source.rename("presentation", "  The big day ");
    expect(source.list().find((item) => item.id === "presentation")?.title).toBe("The big day");
    source.rename("presentation", "   ");
    expect(source.conversation("presentation")!.title).toBe("The big day");
  });
});

describe("questions in the scripted sessions (note, section 4.13)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const FORMS = ["choice", "confirm", "either", "scale", "several", "text", "time"];

  /** Every live session's questions, with the session they are in. */
  const questions = (source: SessionSource) =>
    source.list().flatMap((item) =>
      source.conversation(item.id)!.blocks.flatMap((block) => (block.kind === "question" ? [{ session: item.id, question: block.question }] : [])),
    );

  /** An answer given with the question's own controls: the second option, the last value, the first quick pick, and so on. */
  const answerFor = (question: QuestionRequest): QuestionAnswer => {
    switch (question.form) {
      case "choice":
        return { choices: [question.options[1]!.label] };
      case "text":
        return { text: "The walk by the lake" };
      case "either":
        return { either: question.choices[1] };
      case "confirm":
        return { confirm: "go", dontAskAgain: false };
      case "scale":
        return { scale: question.to };
      case "time":
        return { time: question.suggestions![0]!.value, zone: "Asia/Shanghai" };
      case "several":
        return { parts: question.questions.map(() => null) };
    }
  };

  it("has every form waiting in one session and answered earlier in another, in both languages", () => {
    for (const locale of ["en", "zh-CN"] as const) {
      const all = questions(createFakeSource(locale));
      const forms = (answered: boolean) => [...new Set(all.filter(({ question }) => !!question.answer === answered).map(({ question }) => question.form))].sort();
      expect(forms(false), locale).toEqual(FORMS);
      expect(forms(true), locale).toEqual(FORMS);
      // A session waits on one question at most.
      const waiting = all.filter(({ question }) => !question.answer).map(({ session }) => session);
      expect(new Set(waiting).size, locale).toBe(waiting.length);
    }
  });

  it("replies to each waiting question in the character's words, with what the user picked", () => {
    for (const locale of ["en", "zh-CN"] as const) {
      const source = createFakeSource(locale);
      source.send("presentation", "Hello");
      vi.advanceTimersByTime(FAKE_REPLY_DELAY_MS);
      const lastMessage = (id: string) => source.conversation(id)!.blocks.filter((block) => block.kind === "message").at(-1);
      const generic = lastMessage("presentation");

      for (const { session, question } of questions(source).filter(({ question }) => !question.answer)) {
        const given = answerFor(question);
        source.answerQuestion(session, question.id, given);
        expect(pendingQuestion(source.conversation(session)!), session).toBeUndefined();
        vi.advanceTimersByTime(FAKE_REPLY_DELAY_MS);
        const reply = lastMessage(session);
        expect(reply?.kind === "message" && reply.text, session).not.toBe(generic?.kind === "message" && generic.text);
        const said =
          "choices" in given ? given.choices[0] : "either" in given ? given.either : "time" in given ? formatTime(given, locale) : undefined;
        if (said) expect(reply?.kind === "message" && reply.text, session).toContain(said);
      }
    }
  });

  it("takes the user's words from the composer as the answer to a question of any form", () => {
    const source = createFakeSource("en");
    for (const { session, question } of questions(source).filter(({ question }) => !question.answer)) {
      source.send(session, "Ask me again tomorrow");
      const answered = source.conversation(session)!.blocks.find((block) => block.kind === "question" && block.question.id === question.id);
      expect(answered?.kind === "question" && answered.question.answer, session).toEqual({ words: "Ask me again tomorrow" });
    }
  });

  it("answers only the question a session waits on, so that a late answer from the pet or a notification changes nothing", () => {
    const source = createFakeSource("en");
    const before = source.conversation("cleanup");
    source.answerQuestion("cleanup", "cl1", { choices: ["Everything"] });
    source.answerQuestion("cleanup", "no-such-question", { skipped: true });
    expect(source.conversation("cleanup")).toBe(before);

    source.answerQuestion("cleanup", "cl2", { confirm: "not-now", dontAskAgain: false });
    source.answerQuestion("cleanup", "cl2", { confirm: "go", dontAskAgain: true });
    const cl2 = source.conversation("cleanup")!.blocks.find((block) => block.kind === "question" && block.question.id === "cl2");
    expect(cl2?.kind === "question" && cl2.question.answer).toEqual({ confirm: "not-now", dontAskAgain: false });
    vi.advanceTimersByTime(FAKE_REPLY_DELAY_MS);
    expect(source.conversation("cleanup")!.blocks.filter((block) => block.kind === "message").map((block) => block.kind === "message" && block.text)).toEqual([
      "All right, they stay in To delete for now.",
    ]);
  });

  it("suggests reminder times from now, as dates and times with the offset of the user's zone", () => {
    process.env.TZ = "Asia/Shanghai";
    const suggested = (now: Date) => {
      vi.setSystemTime(now);
      const reminder = questions(createFakeSource("en")).find(({ question }) => question.id === "rm2")!.question;
      return reminder.form === "time" ? reminder.suggestions?.map((suggestion) => suggestion.value) : [];
    };
    // A Tuesday: tonight, tomorrow at noon, and the coming Saturday.
    expect(suggested(new Date(2026, 11, 8, 15, 0))).toEqual(["2026-12-08T21:00+08:00", "2026-12-09T12:30+08:00", "2026-12-12T10:00+08:00"]);
    // On a Saturday, the Saturday a week ahead.
    expect(suggested(new Date(2026, 11, 12, 9, 0))).toEqual(["2026-12-12T21:00+08:00", "2026-12-13T12:30+08:00", "2026-12-19T10:00+08:00"]);
  });
});
