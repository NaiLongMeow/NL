/**
 * System notifications (UI design note, section 4.14), shown by each
 * system's own notification service through tauri-plugin-notification.
 *
 * *(user, 2026-11-19)* They are on by default, and the user can turn them
 * off, for instance not to be disturbed; the choice is kept on this device.
 * Outside the desktop app nothing is shown.
 *
 * A question's notification (section 4.13) carries Either's two answers, or
 * Confirm's Go ahead and Not now, as buttons that answer it, where the
 * system shows them; a click on the notification itself opens the session.
 * tauri-plugin-notification 2.8 shows a notification's actions as buttons
 * on Windows, macOS, and Linux, and reports a click on one, or on the
 * notification, to `onAction`, but only while a listener exists, and on
 * Windows only while the toast is on screen. It has no text reply on the
 * desktop, so a Text question's notification opens the session like the
 * other forms'.
 */

import { isTauri } from "@tauri-apps/api/core";
import {
  isPermissionGranted,
  onAction,
  registerActionTypes,
  requestPermission,
  sendNotification,
  type ActionType,
  type Options,
} from "@tauri-apps/plugin-notification";
import { questionLine } from "../conversation/format";
import type { QuestionAnswer, QuestionRequest } from "../conversation/model";
import type { Messages } from "../i18n/messages";

/** Where the choice is kept. */
export const NOTIFY_KEY = "nl.notifyMessages";

/** A notification shows the start of a long message; the window has the rest. */
export const NOTIFICATION_TEXT = 200;

/** Whether messages may become notifications: yes, unless the user said no. */
export function loadNotify(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): boolean {
  return storage?.getItem(NOTIFY_KEY) !== "off";
}

export function saveNotify(on: boolean, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage) {
  storage?.setItem(NOTIFY_KEY, on ? "on" : "off");
}

/** The body of a message's notification: its text, cut short when long. */
export function notificationText(text: string): string {
  const characters = [...text];
  return characters.length > NOTIFICATION_TEXT ? `${characters.slice(0, NOTIFICATION_TEXT - 1).join("")}…` : text;
}

/** Whether notifications may be shown, asking the system the first time. */
async function permitted(): Promise<boolean> {
  return (await isPermissionGranted()) || (await requestPermission()) === "granted";
}

/** Shows a notification, asking the system for permission the first time. */
export async function notify(title: string, body: string): Promise<void> {
  if (isTauri() && (await permitted())) sendNotification({ title, body: notificationText(body) });
}

/**
 * Whether a question's notification here may carry its buttons. macOS shows
 * two or more actions in an "Options" menu, and a click on that menu's own
 * button reports the first action (the plugin's documentation of
 * `onAction`): a question's buttons there could answer what the user never
 * chose, so its notifications have none on macOS.
 */
const buttonsShown = () => !/Mac OS X|Macintosh/.test(navigator.userAgent);

/** A button of a question's notification, and the answer it gives. */
export interface QuestionButton {
  id: string;
  title: string;
  answer: QuestionAnswer;
}

/**
 * The buttons a question's notification can carry: Either's two answers,
 * and Confirm's Go ahead and Not now, which leave "Don't ask me about this
 * again" unticked, as the pet's do. Other forms have none.
 */
export function questionButtons(question: QuestionRequest, t: Messages): QuestionButton[] {
  if (question.form === "either") return question.choices.map((label, index) => ({ id: `either-${index}`, title: label, answer: { either: label } }));
  if (question.form !== "confirm") return [];
  return [
    { id: "go", title: t.question.goAhead, answer: { confirm: "go", dontAskAgain: false } },
    { id: "not-now", title: t.question.notNow, answer: { confirm: "not-now", dontAskAgain: false } },
  ];
}

/**
 * A question's notification: "Dafeiyu asks" over the question, or for
 * Confirm its title line, with the session and the question it belongs to
 * as the notification's extra data, which `onAction` reports back; and,
 * when `withButtons`, the action type that gives it its buttons.
 */
export function questionNotification(
  session: string,
  name: string,
  question: QuestionRequest,
  t: Messages,
  withButtons: boolean,
): { options: Options; actionType?: ActionType } {
  const actions = withButtons ? questionButtons(question, t).map(({ id, title }) => ({ id, title })) : [];
  const actionType = actions.length > 0 ? { id: `nl-question-${session}-${question.id}`, actions } : undefined;
  const options: Options = {
    title: t.question.title(name),
    body: notificationText(questionLine(question, name, t)),
    extra: { session, question: question.id },
    ...(actionType ? { actionTypeId: actionType.id } : {}),
  };
  return { options, actionType };
}

/** Shows a question's notification, with its buttons where the system shows them well, asking for permission the first time. */
export async function notifyQuestion(session: string, name: string, question: QuestionRequest, t: Messages): Promise<void> {
  if (!isTauri() || !(await permitted())) return;
  const { options, actionType } = questionNotification(session, name, question, t, buttonsShown());
  if (actionType) await registerActionTypes([actionType]);
  sendNotification(options);
}

/** What the user did with a question's notification: clicked it (`tap`), or one of its buttons, by id. */
export interface QuestionAction {
  session: string;
  question: string;
  action: string;
}

/**
 * The answer a click on a question's notification gives: its button's,
 * while that question is still the one its session waits on (`waiting`).
 * A click on the notification itself, or on a button of a question answered
 * since, gives none, and opens the session instead.
 */
export function actionAnswer(waiting: QuestionRequest | undefined, action: QuestionAction, t: Messages): QuestionAnswer | undefined {
  if (waiting?.id !== action.question) return undefined;
  return questionButtons(waiting, t).find((button) => button.id === action.action)?.answer;
}

/**
 * Main window: follows what the user does with questions' notifications.
 * Notifications shown while no listener exists have no buttons, so this
 * starts with the window. Returns the function that stops following.
 */
export function followQuestionActions(onQuestionAction: (action: QuestionAction) => void): () => void {
  if (!isTauri()) return () => {};
  const listener = onAction((event) => {
    const extra = event.notification?.extra;
    if (typeof extra?.session === "string" && typeof extra.question === "string") {
      onQuestionAction({ session: extra.session, question: extra.question, action: event.actionId });
    }
  });
  return () => void listener.then((stop) => stop.unregister());
}
