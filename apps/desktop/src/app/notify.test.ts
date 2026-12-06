import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionRequest } from "../conversation/model";
import { en, zhCN } from "../i18n/messages";
import {
  NOTIFICATION_TEXT,
  NOTIFY_KEY,
  actionAnswer,
  followQuestionActions,
  loadNotify,
  notificationText,
  notify,
  notifyQuestion,
  questionButtons,
  questionNotification,
  saveNotify,
} from "./notify";

/** The desktop app and its notification plugin, as far as these tests need them. */
const tauri = vi.hoisted(() => ({ inApp: true }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => tauri.inApp }));
const plugin = vi.hoisted(() => ({
  isPermissionGranted: vi.fn(async () => true),
  requestPermission: vi.fn(async () => "granted"),
  sendNotification: vi.fn(),
  registerActionTypes: vi.fn(async () => {}),
  onAction: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-notification", () => plugin);

describe("message notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tauri.inApp = true;
  });

  it("are on until the user turns them off", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    expect(loadNotify(storage)).toBe(true);
    saveNotify(false, storage);
    expect(store.get(NOTIFY_KEY)).toBe("off");
    expect(loadNotify(storage)).toBe(false);
    saveNotify(true, storage);
    expect(loadNotify(storage)).toBe(true);
  });

  it("show the start of a long message", () => {
    expect(notificationText("Done.")).toBe("Done.");
    const long = "鱼".repeat(NOTIFICATION_TEXT + 10);
    const shown = notificationText(long);
    expect([...shown]).toHaveLength(NOTIFICATION_TEXT);
    expect(shown.endsWith("…")).toBe(true);
  });

  it("ask for permission the first time, and show nothing without it or outside the desktop app", async () => {
    plugin.isPermissionGranted.mockResolvedValueOnce(false);
    await notify("Dafeiyu", "Found the forecast.");
    expect(plugin.requestPermission).toHaveBeenCalledTimes(1);
    expect(plugin.sendNotification).toHaveBeenCalledWith({ title: "Dafeiyu", body: "Found the forecast." });

    plugin.isPermissionGranted.mockResolvedValueOnce(false);
    plugin.requestPermission.mockResolvedValueOnce("denied");
    await notify("Dafeiyu", "Again.");
    tauri.inApp = false;
    await notify("Dafeiyu", "Outside.");
    expect(plugin.sendNotification).toHaveBeenCalledTimes(1);
  });
});

describe("question notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tauri.inApp = true;
  });

  const either: QuestionRequest = { id: "dn1", form: "either", text: "Hotpot or sushi?", choices: ["Hotpot", "Sushi"] };
  const confirm: QuestionRequest = { id: "cl2", form: "confirm", action: "delete 12 old installers", device: "My laptop" };
  const text: QuestionRequest = { id: "j2", form: "text", text: "What was the best part of today?" };

  it("give Either its two answers and Confirm Go ahead and Not now as buttons, and no other form any", () => {
    expect(questionButtons(either, en)).toEqual([
      { id: "either-0", title: "Hotpot", answer: { either: "Hotpot" } },
      { id: "either-1", title: "Sushi", answer: { either: "Sushi" } },
    ]);
    expect(questionButtons(confirm, zhCN)).toEqual([
      { id: "go", title: "可以", answer: { confirm: "go", dontAskAgain: false } },
      { id: "not-now", title: "先别", answer: { confirm: "not-now", dontAskAgain: false } },
    ]);
    expect(questionButtons(text, en)).toEqual([]);
  });

  it("say who asks and what, carry their session and question, and get their buttons from an action type", () => {
    expect(questionNotification("dinner", "Dafeiyu", either, en, true)).toEqual({
      options: {
        title: en.question.title("Dafeiyu"),
        body: "Hotpot or sushi?",
        extra: { session: "dinner", question: "dn1" },
        actionTypeId: "nl-question-dinner-dn1",
      },
      actionType: {
        id: "nl-question-dinner-dn1",
        actions: [
          { id: "either-0", title: "Hotpot" },
          { id: "either-1", title: "Sushi" },
        ],
      },
    });
    expect(questionNotification("cleanup", "Dafeiyu", confirm, en, false)).toEqual({
      options: {
        title: en.question.title("Dafeiyu"),
        body: en.question.wants("Dafeiyu", "delete 12 old installers", "My laptop"),
        extra: { session: "cleanup", question: "cl2" },
      },
      actionType: undefined,
    });
    const long = questionNotification("journal", "Dafeiyu", { ...text, text: "鱼".repeat(NOTIFICATION_TEXT + 1) }, en, true);
    expect(long.actionType).toBeUndefined();
    expect(long.options.body).toBe(notificationText("鱼".repeat(NOTIFICATION_TEXT + 1)));
  });

  it("register the buttons before showing the notification", async () => {
    await notifyQuestion("dinner", "Dafeiyu", either, en);
    const { options, actionType } = questionNotification("dinner", "Dafeiyu", either, en, true);
    expect(plugin.registerActionTypes).toHaveBeenCalledWith([actionType]);
    expect(plugin.sendNotification).toHaveBeenCalledWith(options);
    expect(plugin.registerActionTypes.mock.invocationCallOrder[0]).toBeLessThan(plugin.sendNotification.mock.invocationCallOrder[0]!);

    await notifyQuestion("journal", "Dafeiyu", text, en);
    expect(plugin.registerActionTypes).toHaveBeenCalledTimes(1);
    expect(plugin.sendNotification).toHaveBeenLastCalledWith(questionNotification("journal", "Dafeiyu", text, en, true).options);
  });

  it("have no buttons on macOS, where a click on its Options menu would answer with the first", async () => {
    const userAgent = vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)");
    try {
      await notifyQuestion("dinner", "Dafeiyu", either, en);
      expect(plugin.registerActionTypes).not.toHaveBeenCalled();
      expect(plugin.sendNotification).toHaveBeenCalledWith(questionNotification("dinner", "Dafeiyu", either, en, false).options);
    } finally {
      userAgent.mockRestore();
    }
  });

  it("show nothing without permission or outside the desktop app", async () => {
    plugin.isPermissionGranted.mockResolvedValueOnce(false);
    plugin.requestPermission.mockResolvedValueOnce("denied");
    await notifyQuestion("dinner", "Dafeiyu", either, en);
    tauri.inApp = false;
    await notifyQuestion("dinner", "Dafeiyu", either, en);
    expect(plugin.registerActionTypes).not.toHaveBeenCalled();
    expect(plugin.sendNotification).not.toHaveBeenCalled();
  });

  it("report a click on a question's notification or its buttons, and nothing about other notifications", async () => {
    const unregister = vi.fn();
    plugin.onAction.mockResolvedValue({ unregister });
    const actions = vi.fn();
    const stop = followQuestionActions(actions);
    const [[report]] = plugin.onAction.mock.calls as unknown as [[(event: unknown) => void]];
    report({ actionId: "either-1", inputValue: null, notification: { id: 1, extra: { session: "dinner", question: "dn1" } } });
    report({ actionId: "tap", inputValue: null, notification: { id: 2, extra: { session: "cleanup", question: "cl2" } } });
    report({ actionId: "tap", inputValue: null, notification: { id: 3, extra: {} } });
    report({ actionId: "tap", inputValue: null, notification: null });
    expect(actions.mock.calls).toEqual([
      [{ session: "dinner", question: "dn1", action: "either-1" }],
      [{ session: "cleanup", question: "cl2", action: "tap" }],
    ]);
    stop();
    await vi.waitFor(() => expect(unregister).toHaveBeenCalledTimes(1));

    tauri.inApp = false;
    followQuestionActions(actions)();
    expect(plugin.onAction).toHaveBeenCalledTimes(1);
  });

  it("answer with the clicked button while the question still waits, and otherwise open the session", () => {
    expect(actionAnswer(either, { session: "dinner", question: "dn1", action: "either-1" }, en)).toEqual({ either: "Sushi" });
    expect(actionAnswer(confirm, { session: "cleanup", question: "cl2", action: "go" }, en)).toEqual({ confirm: "go", dontAskAgain: false });
    expect(actionAnswer(either, { session: "dinner", question: "dn1", action: "tap" }, en)).toBeUndefined();
    // Answered since: the session waits on another question, or on none.
    expect(actionAnswer(text, { session: "dinner", question: "dn1", action: "either-0" }, en)).toBeUndefined();
    expect(actionAnswer(undefined, { session: "dinner", question: "dn1", action: "either-0" }, en)).toBeUndefined();
  });
});
