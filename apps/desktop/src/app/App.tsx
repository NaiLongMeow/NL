/**
 * The main window (UI design note, section 5): the title bar, the sidebar,
 * the open screen (a session, the archive, or settings), and the detail
 * panel, which opens when a tool call is opened and can be pinned.
 *
 * Stage 1 runs on the scripted fake source. The appearance, the interface
 * language, the idle time, notifications, and the pet's settings are real
 * settings, kept on this device. The pet window shows the character in the
 * state of the session open here (pet/channel.ts), with the question it
 * waits on, which the pet can answer; and the character's messages and
 * questions that arrive while this window is not in front show beside the
 * pet or as system notifications (background.ts), where a question's
 * buttons answer it too.
 *
 * A session's actions (UI design note, section 4.15) are the same in its
 * row in the sidebar, its entry in the archive, and the header's menu
 * (conversation/sessionMenu.tsx).
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Tooltip } from "radix-ui";
import { ArchiveScreen } from "../archive/ArchiveScreen";
import { loadAvatars, openAvatarsFolder, openRuntimeFolder, type AvatarList } from "../avatars/avatars";
import { ConversationScreen } from "../conversation/ConversationScreen";
import { createFakeSource } from "../conversation/fake";
import { Header } from "../conversation/Header";
import { questionLine } from "../conversation/format";
import { characterState, pendingQuestion, type SessionKind, type ToolCall, type View } from "../conversation/model";
import { SessionSettings } from "../conversation/SessionSettings";
import { sessionMenu } from "../conversation/sessionMenu";
import { DetailPanel } from "../detail/DetailPanel";
import { I18nProvider, useI18n } from "../i18n/I18n";
import {
  answerMenu,
  answerPet,
  clickThrough,
  followMenu,
  followPet,
  followPetAnswers,
  followPetText,
  menuActions,
  openMainWindow,
  petSay,
  publishCue,
  publishMenuState,
  publishPrefs,
  publishStatus,
  setPetShown,
  setPetSize,
} from "../pet/channel";
import { loadPrefs, savePrefs, type MorePrefs } from "../settings/prefs";
import { autostartEnabled, setAutostart } from "./native";
import { isQuiet } from "./quiet";
import { deliveryFor, questionDelivery, watchMessages, watchQuestions } from "./background";
import { actionAnswer, followQuestionActions, loadNotify, notify, notifyQuestion, saveNotify, type QuestionAction } from "./notify";
import { PET_SCALES, loadPetPrefs, savePetPrefs, type PetPrefs } from "../pet/look";
import { parseIdleLimit, type IdleLimit } from "../conversation/idleLimit";
import { SettingsScreen } from "../settings/SettingsScreen";
import { Sidebar, type Screen } from "../sidebar/Sidebar";
import { applyCustomCss, useAppearance } from "./appearance";
import { customThemes, openCustomThemesFolder, syncCaption, watchTitlebar, type CustomThemes } from "./native";
import { ScreenTitle, TitleBar } from "./TitleBar";
import { CharacterScreen } from "../screens/CharacterScreen";
import { demoData } from "../screens/demo";
import { DevicesScreen } from "../screens/DevicesScreen";
import { FirstRun } from "../screens/FirstRun";
import { MemoryScreen } from "../screens/MemoryScreen";
import { ToolsScreen } from "../screens/ToolsScreen";
import { UsageScreen } from "../screens/UsageScreen";
import styles from "./App.module.css";

export function App() {
  return (
    <I18nProvider>
      <Tooltip.Provider delayDuration={400}>
        <MainWindow />
      </Tooltip.Provider>
    </I18nProvider>
  );
}

/** Where the first run's completion is kept. */
const FIRST_RUN_KEY = "nl.firstRun";

/** Where the idle time is kept. */
const IDLE_LIMIT_KEY = "nl.idleLimit";

function storedIdleLimit(): IdleLimit {
  return parseIdleLimit(globalThis.localStorage?.getItem(IDLE_LIMIT_KEY));
}

/** Below the "medium" breakpoint the sidebar starts closed (--nl-breakpoint-medium). */
const MEDIUM_WIDTH = 720;

function MainWindow() {
  const { t, locale } = useI18n();
  const source = useMemo(() => createFakeSource(locale), [locale]);
  const { appearance, mode, setAppearance } = useAppearance();
  const [custom, setCustom] = useState<CustomThemes | null>(null);
  const [idleLimit, setIdleLimit] = useState(storedIdleLimit);
  const [pet, setPet] = useState(loadPetPrefs);
  const [notifyMessages, setNotifyMessages] = useState(loadNotify);
  const [avatars, setAvatars] = useState<AvatarList | null>(null);
  const [screen, setScreen] = useState<Screen>("session");
  const [selected, setSelected] = useState("errands");
  const [sidebarOpen, setSidebarOpen] = useState(() => (globalThis.innerWidth ?? MEDIUM_WIDTH) >= MEDIUM_WIDTH);
  // Full view is the desktop default (note, section 4.1).
  const [prefs, setPrefs] = useState(loadPrefs);
  const [view, setView] = useState<View>(() => prefs.defaultView);
  const [developerDetails, setDeveloperDetails] = useState(false);
  // What Settings shows of the native side; null until read, or outside the desktop app.
  const [autostart, setAutostartState] = useState<boolean | null>(null);
  const [petClickThrough, setPetClickThrough] = useState(false);
  const [detail, setDetail] = useState<{ open: boolean; pinned: boolean; call?: ToolCall }>({ open: false, pinned: false });
  // The session whose settings dialog is open.
  const [settingsFor, setSettingsFor] = useState<string>();
  // The first-run walkthrough shows once on this device, and again from Settings > Account > Sign out.
  const [firstRun, setFirstRun] = useState(() => globalThis.localStorage?.getItem(FIRST_RUN_KEY) !== "done");
  const demo = demoData(locale);
  const conversation = useSyncExternalStore(source.subscribe, () => source.conversation(selected));
  const devices = useSyncExternalStore(source.subscribe, source.devices);
  const self = devices.find((device) => device.self);

  // The title bar's insets follow maximizing, restoring, and DPI changes.
  useEffect(() => watchTitlebar(), []);

  // Where the title bar takes the system's dark caption color
  // (TitleBar.module.css), that color is lighter while the window is inactive.
  useEffect(() => {
    const root = document.documentElement;
    const mark = (state: "active" | "inactive") => () => (root.dataset.window = state);
    const active = mark("active");
    const inactive = mark("inactive");
    root.dataset.window = document.hasFocus() ? "active" : "inactive";
    window.addEventListener("focus", active);
    window.addEventListener("blur", inactive);
    return () => {
      window.removeEventListener("focus", active);
      window.removeEventListener("blur", inactive);
    };
  }, []);

  const reloadCustom = () => {
    customThemes().then(setCustom, () => setCustom(null));
  };
  useEffect(reloadCustom, []);

  // The custom theme goes on top of the built-in one; then the caption
  // behind the window buttons follows whatever the title bar now shows.
  const customCss = custom?.themes.find((theme) => theme.file === appearance.custom)?.css ?? null;
  useEffect(() => {
    applyCustomCss(document, customCss);
    void syncCaption(document.documentElement, mode);
  }, [customCss, appearance.theme, mode]);

  useEffect(() => source.setIdleLimit(idleLimit), [source, idleLimit]);

  // The pet shows the character in the state of the session open here.
  useEffect(() => answerPet(), []);
  // The pet is shown unless the user hid it. Its own menu can hide it too,
  // and can ask for Settings (src-tauri/src/pet.rs).
  useEffect(() => setPetShown(pet.shown), []);
  useEffect(() => setPetSize(PET_SCALES[pet.size]), []);
  useEffect(
    () =>
      followPet(
        (shown) => setPet((current) => (current.shown === shown ? current : { ...current, shown })),
        () => setScreen("settings"),
      ),
    [],
  );
  useEffect(() => savePetPrefs(pet), [pet]);

  // A message that arrives while this window is not in front also shows
  // beside the pet, or as a system notification (note, section 4.14).
  const delivery = useRef({ petShown: pet.shown, notifications: notifyMessages, quietHours: prefs.quietHours });
  delivery.current = { petShown: pet.shown, notifications: notifyMessages, quietHours: prefs.quietHours };
  useEffect(
    () =>
      watchMessages(source, (arrival) => {
        const { quietHours, ...state } = delivery.current;
        const where = deliveryFor({ focused: document.hasFocus(), quiet: isQuiet(new Date(), quietHours), ...state });
        if (where === "pet") petSay(arrival.id, arrival.text);
        if (where === "notification") void notify(source.conversation(arrival.session)?.character.name ?? t.app.name, arrival.text);
      }),
    [source],
  );
  const changeNotifyMessages = (on: boolean) => {
    saveNotify(on);
    setNotifyMessages(on);
  };
  const petCue = conversation ? characterState(conversation) : "idle";
  useEffect(() => publishCue(petCue), [petCue]);

  // Beside the pet: an activity line while the session it follows is working,
  // and the question that session waits on (note, sections 4.13 and 6).
  const petActivity = petCue === "working" ? (conversation?.activity?.text ?? null) : null;
  const waiting = conversation && petCue === "question" ? pendingQuestion(conversation) : undefined;
  const petQuestion = useMemo(
    () => (conversation && waiting ? { session: conversation.id, name: conversation.character.name, question: waiting } : null),
    [conversation?.id, conversation?.character.name, waiting],
  );
  useEffect(() => publishStatus({ activity: petActivity, question: petQuestion }), [petActivity, petQuestion]);

  // A question that starts waiting while this window is not in front is
  // announced as a message is, beside the pet or as a notification, unless
  // it is in the session the pet follows, whose question the pet shows.
  const followed = useRef(selected);
  followed.current = selected;
  useEffect(
    () =>
      watchQuestions(source, ({ session, question }) => {
        const { quietHours, ...state } = delivery.current;
        const where = questionDelivery({
          focused: document.hasFocus(),
          quiet: isQuiet(new Date(), quietHours),
          followed: session === followed.current,
          ...state,
        });
        const name = source.conversation(session)?.character.name ?? t.app.name;
        if (where === "pet") petSay(`${session}/${question.id}`, questionLine(question, name, t));
        if (where === "notification") void notifyQuestion(session, name, question, t);
      }),
    [source],
  );

  // What is answered beside the pet, or with a notification's buttons, goes
  // to the question's session, which takes it only while the question still
  // waits (source.ts): it may have been answered here since.
  useEffect(() => followPetAnswers(({ session, question, answer }) => source.answerQuestion(session, question, answer)), [source]);
  const questionAction = useRef<(action: QuestionAction) => void>(() => {});
  useEffect(() => followQuestionActions((action) => questionAction.current(action)), []);

  // What is said to the pet goes to this device's most recently active
  // session, or a new device session, which this window then shows too, so
  // that the pet and the window follow the same session (note, section 6).
  const sendFromPet = useRef<(text: string) => void>(() => {});
  useEffect(() => followPetText((text) => sendFromPet.current(text)), []);

  // The pet's menu (src/menu) lists the sessions the pet can follow, this
  // device's and the shared ones, and acts through this window.
  const list = useSyncExternalStore(source.subscribe, source.list);
  useEffect(() => answerMenu(), []);
  useEffect(() => {
    const sessions = list.filter((item) => item.kind === "shared" || item.deviceId === self?.id);
    publishMenuState({ sessions, followed: screen === "session" ? selected : null });
  }, [list, self?.id, screen, selected]);
  const menuRequests = useRef({ newSession: (_: SessionKind) => {}, openSession: (_: string) => {}, setPetPrefs: (_: PetPrefs) => {} });
  useEffect(
    () =>
      followMenu({
        newSession: (kind) => menuRequests.current.newSession(kind),
        openSession: (id) => menuRequests.current.openSession(id),
        setPetPrefs: (prefs) => menuRequests.current.setPetPrefs(prefs),
      }),
    [],
  );

  // An agent may install an avatar at any time, so the list is read again
  // whenever Settings opens and whenever the window comes back to the front.
  const reloadAvatars = () => {
    loadAvatars().then(setAvatars, () => setAvatars(null));
  };
  useEffect(() => {
    if (screen !== "settings") return;
    reloadAvatars();
    window.addEventListener("focus", reloadAvatars);
    return () => window.removeEventListener("focus", reloadAvatars);
  }, [screen]);
  const changePet = (next: PetPrefs) => {
    setPet(next);
    publishPrefs(next);
    if (next.shown !== pet.shown) setPetShown(next.shown);
    if (next.size !== pet.size) setPetSize(PET_SCALES[next.size]);
  };
  const changePrefs = (next: MorePrefs) => {
    savePrefs(next);
    setPrefs(next);
  };
  useEffect(() => {
    if (screen !== "settings") return;
    autostartEnabled().then(setAutostartState, () => setAutostartState(null));
    clickThrough().then(setPetClickThrough, () => {});
  }, [screen]);

  const openSession = (id: string) => {
    setScreen("session");
    setSelected(id);
    if (!detail.pinned) setDetail({ ...detail, open: false, call: undefined });
  };
  const newSession = (kind: SessionKind) => openSession(source.start(kind));
  menuRequests.current = { newSession, openSession, setPetPrefs: changePet };
  sendFromPet.current = (text) => {
    const mine = list.find((item) => item.kind === "device" && item.deviceId === self?.id);
    const id = mine?.id ?? source.start("device");
    source.send(id, text);
    openSession(id);
  };
  questionAction.current = (action) => {
    const asking = source.conversation(action.session);
    const answer = actionAnswer(asking && pendingQuestion(asking), action, t);
    if (answer) return source.answerQuestion(action.session, action.question, answer);
    openSession(action.session);
    openMainWindow();
  };

  const menuFor = (id: string) => sessionMenu(source, t, id, { open: openSession, settings: setSettingsFor });
  const settingsSession = settingsFor === undefined ? undefined : source.conversation(settingsFor);
  const changeIdleLimit = (limit: IdleLimit) => {
    globalThis.localStorage?.setItem(IDLE_LIMIT_KEY, String(limit));
    setIdleLimit(limit);
  };

  const screenTitles: Record<Exclude<Screen, "session">, string> = {
    archive: t.archive.title,
    character: t.screens.character.title,
    memory: t.sidebar.memory,
    tools: t.sidebar.tools,
    devices: t.sidebar.devicesScreen,
    usage: t.sidebar.usage,
    settings: t.settings.title,
  };

  let main;
  switch (screen) {
    case "session":
      main = (
        <ConversationScreen
          key={`${locale}-${selected}`}
          source={source}
          id={selected}
          view={view}
          onOpen={(call) => setDetail({ ...detail, open: true, call })}
          onOpenSession={openSession}
        />
      );
      break;
    case "archive":
      main = <ArchiveScreen source={source} onOpenSession={openSession} menuFor={menuFor} />;
      break;
    case "character":
      main = <CharacterScreen key={locale} packs={demo.packs} />;
      break;
    case "memory":
      main = <MemoryScreen key={locale} {...demo.memory} />;
      break;
    case "tools":
      main = <ToolsScreen key={locale} toolsets={demo.toolsets} />;
      break;
    case "devices":
      main = <DevicesScreen key={locale} devices={devices} sessions={list} details={demo.devices} />;
      break;
    case "usage":
      main = <UsageScreen data={demo.usage} />;
      break;
    case "settings":
      main = (
        <SettingsScreen
          appearance={appearance}
          mode={mode}
          onAppearance={setAppearance}
          custom={custom}
          onReloadCustom={reloadCustom}
          onOpenCustomFolder={() => void openCustomThemesFolder()}
          idleLimit={idleLimit}
          onIdleLimit={changeIdleLimit}
          notifyMessages={notifyMessages}
          onNotifyMessages={changeNotifyMessages}
          pet={pet}
          onPet={changePet}
          avatars={avatars}
          onReloadAvatars={reloadAvatars}
          onOpenAvatarsFolder={() => void openAvatarsFolder()}
          onOpenRuntimeFolder={() => void openRuntimeFolder()}
          onSignOut={() => setFirstRun(true)}
          prefs={prefs}
          onPrefs={changePrefs}
          developerDetails={developerDetails}
          onDeveloperDetails={setDeveloperDetails}
          autostart={autostart}
          onAutostart={(on) => {
            setAutostartState(on);
            void setAutostart(on).catch(() => autostartEnabled().then(setAutostartState));
          }}
          clickThrough={petClickThrough}
          onClickThrough={(on) => {
            setPetClickThrough(on);
            menuActions.setClickThrough(on);
          }}
        />
      );
      break;
  }

  return (
    <div className={styles.window}>
      <TitleBar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        onNewSession={newSession}
        deviceName={self?.name ?? ""}
      >
        {screen === "session" && conversation ? (
          <Header
            source={source}
            conversation={conversation}
            view={view}
            onViewChange={setView}
            developerDetails={developerDetails}
            onDeveloperDetailsChange={setDeveloperDetails}
            onOpenSession={openSession}
            menu={menuFor(conversation.id)}
          />
        ) : (
          screen !== "session" && <ScreenTitle>{screenTitles[screen]}</ScreenTitle>
        )}
      </TitleBar>
      <div className={styles.layout} data-sidebar={sidebarOpen ? "open" : "closed"} data-detail={detail.open || undefined}>
        {sidebarOpen && (
          <Sidebar
            source={source}
            selected={selected}
            screen={screen}
            onSelect={openSession}
            onScreen={(next) => setScreen(next)}
            menuFor={menuFor}
            onNewSession={newSession}
            deviceName={self?.name ?? ""}
          />
        )}
        {main}
        {detail.open && screen === "session" && (
          <DetailPanel
            call={detail.call}
            pinned={detail.pinned}
            developerDetails={developerDetails}
            onPin={(pinned) => setDetail({ ...detail, pinned })}
            onClose={() => setDetail({ open: false, pinned: false })}
          />
        )}
      </div>
      {settingsFor !== undefined && settingsSession && !settingsSession.archived && (
        <SessionSettings
          key={settingsFor}
          conversation={settingsSession}
          onClose={() => setSettingsFor(undefined)}
          onSave={(title, acceptsTasks) => {
            source.rename(settingsFor, title);
            source.setAcceptsTasks(settingsFor, acceptsTasks);
            setSettingsFor(undefined);
          }}
        />
      )}
      {firstRun && (
        <FirstRun
          gateway={demo.gateway}
          deviceName={self?.name ?? ""}
          onDone={() => {
            globalThis.localStorage?.setItem(FIRST_RUN_KEY, "done");
            setFirstRun(false);
          }}
        />
      )}
    </div>
  );
}
