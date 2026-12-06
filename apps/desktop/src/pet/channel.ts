/**
 * How the main window tells the pet window what to show: the character's
 * cue (the state of the session open in the main window, UI design note,
 * section 6), a question that session waits on, and the pet settings, as
 * Tauri events; the pet sends back what the user says or answers there.
 * The pet asks for the current cue when it starts, since it may start after
 * the main window sent one. Whether the pet is shown goes through the app
 * (src-tauri/src/pet.rs), which tells both windows whenever it changes. The
 * pet's and the tray's menus are drawn in the menu window (src/menu,
 * src-tauri/src/menu.rs), which sends its requests on as events too.
 * Outside the desktop app nothing is sent and nothing arrives.
 */

import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit, emitTo, listen } from "@tauri-apps/api/event";
import type { QuestionAnswer, QuestionRequest, SessionKind } from "../conversation/model";
import type { SessionSummary } from "../conversation/source";
import type { AvatarCue } from "../ui/Avatar";
import type { PetPrefs } from "./look";

/** The windows' labels in tauri.conf.json. */
const PET = "pet";
const MAIN = "main";
const MENU = "menu";
const CUE = "nl-pet-cue";
const PREFS = "nl-pet-prefs";
const READY = "nl-pet-ready";
/** A message for the pet's bubble (UI design note, section 4.14). */
const SAY = "nl-pet-say";
/** Sent by the app (pet.rs) whenever the pet is shown or hidden. */
const SHOWN = "nl-pet-shown";
/** Sent by the menu window to the main window (followMenu). */
const OPEN_SETTINGS = "nl-open-settings";
const NEW_SESSION = "nl-new-session";
const OPEN_SESSION = "nl-open-session";
const SET_PREFS = "nl-pet-set-prefs";
/** Sent by the menu window to the pet: play, as a double click does; open the input. */
const PLAY = "nl-pet-play";
const OPEN_INPUT = "nl-pet-open-input";
/** Sent by the main window to the pet: its activity line and the question waiting. */
const STATUS = "nl-pet-status";
/** Sent by the pet to the main window: the user's words, a question's answer. */
const PET_SEND = "nl-pet-send";
const PET_ANSWER = "nl-pet-answer";
/** What the pet's menu lists, sent by the main window to the menu window, which asks for it when it starts. */
const MENU_STATE = "nl-menu-state";
const MENU_READY = "nl-menu-ready";
/** Sent by the native side (menu.rs) to the menu window to open a menu. */
const MENU_OPEN = "nl-menu-open";

let lastCue: AvatarCue = "idle";

/** Main window: tells the pet what the character is doing now. */
export function publishCue(cue: AvatarCue) {
  lastCue = cue;
  if (isTauri()) emitTo(PET, CUE, cue).catch(() => {});
}

/** Main window: shows the character's message beside the pet. */
export function petSay(id: string, text: string) {
  if (isTauri()) emitTo(PET, SAY, { id, text }).catch(() => {});
}

/** A message for the pet's bubble. */
export interface PetMessage {
  id: string;
  text: string;
}

/** Pet window: brings the main window to the front (pet.rs), as a click on a bubble asks. */
export function openMainWindow() {
  if (isTauri()) invoke("open_main").catch(() => {});
}

/** Main window: tells the pet that its settings changed. */
export function publishPrefs(prefs: PetPrefs) {
  if (isTauri()) emitTo(PET, PREFS, prefs).catch(() => {});
}

/** Main window: answers a pet that has just started with the current cue. Returns the function that stops answering. */
export function answerPet(): () => void {
  if (!isTauri()) return () => {};
  const stop = listen(READY, () => {
    publishCue(lastCue);
    publishStatus(lastStatus);
  });
  return () => void stop.then((unlisten) => unlisten());
}

/** What the pet shows besides its cue (note, section 6). */
export interface PetStatus {
  /** What the character is doing, while it works: a short line beside the pet. */
  activity: string | null;
  /** The question the session the pet follows waits on (note, section 4.13): a small card beside the pet. */
  question: PetQuestionStatus | null;
}

/** A waiting question, with the session it waits in and the character who asks. */
export interface PetQuestionStatus {
  session: string;
  name: string;
  question: QuestionRequest;
}

let lastStatus: PetStatus = { activity: null, question: null };

/** Main window: tells the pet what to show besides its cue. */
export function publishStatus(status: PetStatus) {
  lastStatus = status;
  if (isTauri()) emitTo(PET, STATUS, status).catch(() => {});
}

/** Pet window: follows the status, and the pet menu's Say something. Returns the function that stops following. */
export function followStatus(onStatus: (status: PetStatus) => void, onOpenInput: () => void): () => void {
  if (!isTauri()) return () => {};
  const listeners = [listen<PetStatus>(STATUS, (event) => onStatus(event.payload)), listen(OPEN_INPUT, () => onOpenInput())];
  return () => {
    for (const listener of listeners) void listener.then((unlisten) => unlisten());
  };
}

/** Pet window: sends the user's words to this device's most recently active session, or a new one. */
export function sendPetText(text: string) {
  if (isTauri()) emitTo(MAIN, PET_SEND, text).catch(() => {});
}

/** Main window: receives text from the pet's input. Returns the function that stops receiving. */
export function followPetText(onSend: (text: string) => void): () => void {
  if (!isTauri()) return () => {};
  const stop = listen<string>(PET_SEND, (event) => onSend(event.payload));
  return () => void stop.then((unlisten) => unlisten());
}

/** A question's answer given beside the pet. */
export interface PetAnswer {
  session: string;
  question: string;
  answer: QuestionAnswer;
}

/** Pet window: answers the question `question` of session `session`. */
export function answerFromPet(session: string, question: string, answer: QuestionAnswer) {
  if (isTauri()) emitTo(MAIN, PET_ANSWER, { session, question, answer } satisfies PetAnswer).catch(() => {});
}

/** Main window: receives the answers given beside the pet. Returns the function that stops receiving. */
export function followPetAnswers(onAnswer: (answer: PetAnswer) => void): () => void {
  if (!isTauri()) return () => {};
  const stop = listen<PetAnswer>(PET_ANSWER, (event) => onAnswer(event.payload));
  return () => void stop.then((unlisten) => unlisten());
}

/** Pet window: opens session `id` in the main window and brings it to the front, as a question's Details asks. */
export function openInMain(id: string) {
  toMain(OPEN_SESSION, id);
}

/** Main window: resizes the pet to `scale` times its configured size (pet.rs). */
export function setPetSize(scale: number) {
  if (isTauri()) invoke("set_pet_size", { scale }).catch(() => {});
}

/** Whether the pet lets clicks through now (menu.rs); false outside the desktop app. */
export async function clickThrough(): Promise<boolean> {
  return isTauri() ? invoke<boolean>("click_through") : false;
}

/** Main window: shows or hides the pet. */
export function setPetShown(shown: boolean) {
  if (isTauri()) invoke("set_pet_shown", { shown }).catch(() => {});
}

/**
 * Main window: calls `onShown` when the pet is shown or hidden, whoever did
 * it, and `onOpenSettings` when a menu asks for Settings. Returns the
 * function that stops the calls.
 */
export function followPet(onShown: (shown: boolean) => void, onOpenSettings: () => void): () => void {
  if (!isTauri()) return () => {};
  const listeners = [listen<boolean>(SHOWN, (event) => onShown(event.payload)), listen(OPEN_SETTINGS, () => onOpenSettings())];
  return () => {
    for (const listener of listeners) void listener.then((unlisten) => unlisten());
  };
}

/** What the pet's menu needs from the main window. */
export interface MenuState {
  /** The live sessions the pet can follow: this device's and the shared ones. */
  sessions: SessionSummary[];
  /** The session open in the main window, which the pet follows. */
  followed: string | null;
}

let lastMenuState: MenuState = { sessions: [], followed: null };

/** Main window: tells the menu window what the pet's menu lists. */
export function publishMenuState(state: MenuState) {
  lastMenuState = state;
  if (isTauri()) emitTo(MENU, MENU_STATE, state).catch(() => {});
}

/** Main window: answers a menu window that has just started with the current state. */
export function answerMenu(): () => void {
  if (!isTauri()) return () => {};
  const stop = listen(MENU_READY, () => publishMenuState(lastMenuState));
  return () => void stop.then((unlisten) => unlisten());
}

/** Menu window: follows the menu state and the requests to open a menu, then says it is ready. */
export function subscribeMenu<R>(onState: (state: MenuState) => void, onOpen: (request: R) => void): () => void {
  if (!isTauri()) return () => {};
  const listeners = [listen<MenuState>(MENU_STATE, (event) => onState(event.payload)), listen<R>(MENU_OPEN, (event) => onOpen(event.payload))];
  void Promise.all(listeners).then(() => emit(MENU_READY));
  return () => {
    for (const listener of listeners) void listener.then((unlisten) => unlisten());
  };
}

/** Pet window: opens the pet's menu where the pointer is, in the menu window (menu.rs). */
export function openPetMenu() {
  if (isTauri()) invoke("open_menu", { kind: "pet" }).catch(() => {});
}

/** Pet window: calls `onPlay` when the pet's menu asks it to play. Returns the function that stops the calls. */
export function followPlay(onPlay: () => void): () => void {
  if (!isTauri()) return () => {};
  const stop = listen(PLAY, () => onPlay());
  return () => void stop.then((unlisten) => unlisten());
}

/**
 * What the menu window asks of the main window: start or open a session,
 * open Settings, or change the pet's settings, which the main window keeps
 * and passes on to the pet.
 */
export interface MenuRequests {
  newSession: (kind: SessionKind) => void;
  openSession: (id: string) => void;
  setPetPrefs: (prefs: PetPrefs) => void;
}

/** Main window: follows the menu window's requests. Returns the function that stops following. */
export function followMenu(requests: MenuRequests): () => void {
  if (!isTauri()) return () => {};
  const listeners = [
    listen<SessionKind>(NEW_SESSION, (event) => requests.newSession(event.payload)),
    listen<string>(OPEN_SESSION, (event) => requests.openSession(event.payload)),
    listen<PetPrefs>(SET_PREFS, (event) => requests.setPetPrefs(event.payload)),
  ];
  return () => {
    for (const listener of listeners) void listener.then((unlisten) => unlisten());
  };
}

/**
 * Menu window: what its items do. Each reaches the window that owns the
 * thing: the main window for sessions, Settings, and the pet's settings; the
 * pet for play; the native side for the windows and quitting.
 */
export const menuActions = {
  openMain: () => openMainWindow(),
  newSession: (kind: SessionKind) => toMain(NEW_SESSION, kind),
  openSession: (id: string) => toMain(OPEN_SESSION, id),
  openSettings: () => toMain(OPEN_SETTINGS, null),
  setPetPrefs: (prefs: PetPrefs) => {
    if (isTauri()) emitTo(MAIN, SET_PREFS, prefs).catch(() => {});
  },
  setPetShown: (shown: boolean) => setPetShown(shown),
  play: () => {
    if (isTauri()) emitTo(PET, PLAY, null).catch(() => {});
  },
  openInput: () => {
    if (isTauri()) emitTo(PET, OPEN_INPUT, null).catch(() => {});
  },
  setClickThrough: (on: boolean) => {
    if (isTauri()) invoke("set_click_through", { on }).catch(() => {});
  },
  petToCorner: () => {
    if (isTauri()) invoke("pet_to_corner").catch(() => {});
  },
  quit: () => {
    if (isTauri()) invoke("quit").catch(() => {});
  },
  close: () => {
    if (isTauri()) invoke("close_menu").catch(() => {});
  },
};

export type MenuActions = typeof menuActions;

/** Sends `event` to the main window and brings it to the front. */
function toMain(event: string, payload: unknown) {
  if (!isTauri()) return;
  emitTo(MAIN, event, payload).catch(() => {});
  openMainWindow();
}

/** Pet window: receives cues, settings, and messages, then says it is ready. Returns the function that stops receiving. */
export function subscribePet(
  onCue: (cue: AvatarCue) => void,
  onPrefs: (prefs: PetPrefs) => void,
  onSay: (message: PetMessage) => void,
): () => void {
  if (!isTauri()) return () => {};
  const listeners = [
    listen<AvatarCue>(CUE, (event) => onCue(event.payload)),
    listen<PetPrefs>(PREFS, (event) => onPrefs(event.payload)),
    listen<PetMessage>(SAY, (event) => onSay(event.payload)),
  ];
  void Promise.all(listeners).then(() => emit(READY));
  return () => {
    for (const listener of listeners) void listener.then((unlisten) => unlisten());
  };
}
