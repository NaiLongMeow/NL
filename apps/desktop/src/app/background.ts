/**
 * Messages that arrive while NL is not in front (UI design note, section
 * 4.14).
 *
 * *(user, 2026-11-19)* A message the character sends (the message tool, M5)
 * while the main window does not have the focus, because another app is in
 * front or the window is minimized or hidden, also reaches the user outside
 * the window: as a bubble beside the pet when the pet is shown, and as a
 * system notification otherwise, if notifications are on, which they are
 * until the user turns them off. With the main window in front, the session
 * shows the message and nothing else does.
 *
 * Only the messages of this device's own sessions and of shared sessions
 * count: another device's session reaches the user through that device.
 *
 * A question that starts waiting is announced the same way (section 4.13),
 * except that the pet already shows a question of the session it follows.
 */

import type { Block, QuestionRequest } from "../conversation/model";
import type { SessionSource } from "../conversation/source";

/** Where a message that arrives now goes, besides its session. */
export type Delivery = "none" | "pet" | "notification";

export function deliveryFor(state: { focused: boolean; petShown: boolean; notifications: boolean; quiet?: boolean }): Delivery {
  // Do not disturb (quiet.ts): the message waits in its session.
  if (state.focused || state.quiet) return "none";
  if (state.petShown) return "pet";
  return state.notifications ? "notification" : "none";
}

/** A message that has just arrived. */
export interface Arrival {
  session: string;
  id: string;
  text: string;
}

/**
 * The finished messages of these sessions that are not in `seen`, oldest
 * first; `seen` then holds them too. A message still streaming waits until
 * it has finished.
 */
export function newMessages(seen: Set<string>, sessions: Iterable<{ id: string; blocks: readonly Block[] }>): Arrival[] {
  const arrivals: Arrival[] = [];
  for (const session of sessions) {
    for (const block of session.blocks) {
      if (block.kind !== "message" || block.streaming || seen.has(block.id)) continue;
      seen.add(block.id);
      arrivals.push({ session: session.id, id: block.id, text: block.text });
    }
  }
  return arrivals;
}

/** This device's sessions and the shared ones, with their blocks: the sessions whose news reaches the user here. */
function ownSessions(source: SessionSource): { id: string; blocks: readonly Block[] }[] {
  const self = source.devices().find((device) => device.self)?.id;
  return source
    .list()
    .filter((summary) => summary.kind === "shared" || summary.deviceId === self)
    .flatMap((summary) => {
      const conversation = source.conversation(summary.id);
      return conversation ? [{ id: summary.id, blocks: conversation.blocks }] : [];
    });
}

/**
 * Calls `onMessage` for every message that arrives from now on in this
 * device's sessions and in shared sessions; the messages already there are
 * history. Returns the function that stops the calls.
 */
export function watchMessages(source: SessionSource, onMessage: (arrival: Arrival) => void): () => void {
  const seen = new Set<string>();
  newMessages(seen, ownSessions(source));
  return source.subscribe(() => {
    for (const arrival of newMessages(seen, ownSessions(source))) onMessage(arrival);
  });
}

/** A question that has just started waiting, in session `session`. */
export interface Asked {
  session: string;
  question: QuestionRequest;
}

/**
 * The questions of these sessions that wait for an answer and are not in
 * `seen`, oldest first; `seen` then holds them too, so that a question
 * shown again by a rewind and a restore is not announced twice.
 */
export function newQuestions(seen: Set<string>, sessions: Iterable<{ id: string; blocks: readonly Block[] }>): Asked[] {
  const asked: Asked[] = [];
  for (const session of sessions) {
    for (const block of session.blocks) {
      if (block.kind !== "question" || block.question.answer) continue;
      const key = `${session.id}/${block.question.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      asked.push({ session: session.id, question: block.question });
    }
  }
  return asked;
}

/**
 * Calls `onQuestion` for every question that starts waiting from now on in
 * this device's sessions and in shared sessions; the questions waiting
 * already were announced when they were asked. Returns the function that
 * stops the calls.
 */
export function watchQuestions(source: SessionSource, onQuestion: (asked: Asked) => void): () => void {
  const seen = new Set<string>();
  newQuestions(seen, ownSessions(source));
  return source.subscribe(() => {
    for (const asked of newQuestions(seen, ownSessions(source))) onQuestion(asked);
  });
}

/**
 * Where a question that starts waiting now is announced, besides its
 * session: where a message would go (`deliveryFor`), except that the pet
 * needs no announcement of a question in the session it follows, which it
 * shows as its small card anyway.
 */
export function questionDelivery(state: Parameters<typeof deliveryFor>[0] & { followed: boolean }): Delivery {
  const where = deliveryFor(state);
  return where === "pet" && state.followed ? "none" : where;
}
