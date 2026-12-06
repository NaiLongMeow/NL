/**
 * The desktop pet window (UI design note, section 6): the character and
 * nothing else, on a transparent window.
 *
 * It shows the look chosen in Settings (look.ts): the built-in ball, or an
 * avatar's light, code, or Live2D rendition, drawn by @nl/stage. A code
 * avatar's page runs in a sandboxed frame that takes no pointer events, so
 * this window keeps the pointer, dragging, and its menus for itself.
 * The character's cue comes from the main window (channel.ts): the state of
 * the session open there. Pointing at the pet, pressing it, and dragging it
 * reach the avatar as pointer cues, and a Live2D avatar looks at the pointer.
 * Dragging moves the window. A right click opens the pet's menu, which is
 * drawn in the menu window (src/menu); its Play plays as a double click
 * does. *(user, 2026-11-19)* A double click is too easy to do by accident to close
 * anything, so it only plays: the ball jumps for joy, and an avatar pack
 * bounces with a happy face.
 *
 * A message the character sends while the main window is not in front
 * shows in a bubble above it (PetBubble, app/background.ts). A question the
 * followed session waits on shows above it as a small card (PetQuestion),
 * which answers the forms it can show; while it waits, what the pet's input
 * sends is the answer, in the user's own words (UI design note, section
 * 4.13). The input, the question, a bubble, and the activity line share the
 * place above the character, in that order of precedence.
 *
 * When a Live2D or code avatar cannot load (no WebGL, a broken model, a page
 * that never says it is ready), the pet falls back to the same avatar's
 * light-mode look, or to the ball.
 */

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { mountCode, mountLight, mountLive2D, type AvatarView } from "@nl/stage";
import { avatarFileUrl, checkAvatar, loadAvatars, runtimeFileUrl, type AvatarList } from "../avatars/avatars";
import { shouldStartDrag, type Point } from "../drag";
import { useI18n } from "../i18n/I18n";
import { Avatar, type AvatarCue } from "../ui/Avatar";
import {
  answerFromPet,
  followPlay,
  followStatus,
  openInMain,
  openMainWindow,
  openPetMenu,
  sendPetText,
  subscribePet,
  type PetMessage,
  type PetStatus,
} from "./channel";
import { chooseLook, loadPetPrefs, lookId, type Look } from "./look";
import { PetBubble } from "./PetBubble";
import { PetActivity, PetInput, PetQuestion } from "./PetPanels";
import styles from "./PetWindow.module.css";

/** The ball's share of the window's shorter side. */
const BALL_SHARE = 0.62;

/** How long a click waits for a second one before it opens the input, in milliseconds. */
export const CLICK_MS = 280;

/** How long a double click's play lasts, in milliseconds (the ball's `joy` in Avatar.module.css). */
export const PLAY_MS = 1200;

export function PetWindow() {
  const { t } = useI18n();
  const [prefs, setPrefs] = useState(loadPetPrefs);
  const [cue, setCue] = useState<AvatarCue>("idle");
  const [list, setList] = useState<AvatarList | null>(null);
  /** The looks (`lookId`) that failed to load since the avatars were last listed; the pet passes over them. */
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState<PetMessage | null>(null);
  const [status, setStatus] = useState<PetStatus>({ activity: null, question: null });
  const [inputOpen, setInputOpen] = useState(false);
  /** A click waits this long to see whether it is the first of a double click, which plays instead. */
  const clickTimer = useRef<number | undefined>(undefined);
  const view = useRef<AvatarView | null>(null);
  const pressedAt = useRef<Point | null>(null);

  useEffect(() => subscribePet(setCue, setPrefs, setMessage), []);
  useEffect(() => followStatus(setStatus, () => setInputOpen(true)), []);
  useEffect(() => () => window.clearTimeout(clickTimer.current), []);
  useEffect(() => {
    let current = true;
    setFailed(new Set());
    loadAvatars().then(
      (next) => current && setList(next),
      () => current && setList(null),
    );
    return () => {
      current = false;
    };
  }, [prefs]);
  useEffect(() => {
    const resize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const avatars = useMemo(() => list?.avatars.map(checkAvatar) ?? [], [list]);
  const waiting = status.question;
  const live2d = list?.live2d ?? "no-runtime";
  const look = chooseLook(prefs, avatars, live2d, failed);

  // The pointer, for the avatar's pointer cues and for its gaze; and dragging the window.
  const pointer = (next: "hover" | "press" | "drag" | null) => view.current?.setPointer(next);
  useEffect(() => {
    const release = () => {
      if (pressedAt.current) pointer("hover");
      pressedAt.current = null;
    };
    const move = (event: globalThis.MouseEvent) => {
      if (!pressedAt.current || (event.buttons & 1) === 0) return;
      if (shouldStartDrag(pressedAt.current, { x: event.screenX, y: event.screenY })) {
        pressedAt.current = null;
        pointer("drag");
        void getCurrentWindow().startDragging();
      }
    };
    window.addEventListener("mouseup", release);
    window.addEventListener("mousemove", move);
    return () => {
      window.removeEventListener("mouseup", release);
      window.removeEventListener("mousemove", move);
    };
  }, []);
  const onMouseMove = (event: MouseEvent) => {
    view.current?.lookAt({ x: (event.clientX / size.width) * 2 - 1, y: 1 - (event.clientY / size.height) * 2 });
  };

  // A double click plays, once at a time; nothing it does lasts.
  const play = () => {
    if (playing) return;
    setPlaying(true);
    view.current?.playGesture("bounce");
    view.current?.setExpression("happy");
    window.setTimeout(() => {
      setPlaying(false);
      view.current?.setExpression(null);
    }, PLAY_MS);
  };
  // The pet's menu plays too; the listener calls the latest `play`, which knows whether one is running.
  const playNow = useRef(play);
  playNow.current = play;
  useEffect(() => followPlay(() => playNow.current()), []);

  return (
    <div
      className={styles.pet}
      title={t.pet.hint}
      data-look={look.kind}
      onMouseEnter={() => pointer("hover")}
      onMouseLeave={() => {
        pointer(null);
        view.current?.lookAt(null);
      }}
      onMouseMove={onMouseMove}
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        pressedAt.current = { x: event.screenX, y: event.screenY };
        pointer("press");
      }}
      onClick={(event) => {
        if (event.detail !== 1) return;
        window.clearTimeout(clickTimer.current);
        clickTimer.current = window.setTimeout(() => setInputOpen(true), CLICK_MS);
      }}
      onDoubleClick={() => {
        window.clearTimeout(clickTimer.current);
        play();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        openPetMenu();
      }}
    >
      {look.kind === "ball" ? (
        <span className={styles.ball}>
          <Avatar size={Math.round(Math.min(size.width, size.height) * BALL_SHARE)} cue={cue} play={playing ? "joy" : undefined} />
        </span>
      ) : (
        <PackView key={lookId(look)} look={look} cue={cue} view={view} onFail={(id) => setFailed((before) => new Set(before).add(id))} />
      )}
      {inputOpen ? (
        <PetInput
          placeholder={waiting ? t.composer.answerPlaceholder(waiting.name) : undefined}
          onSend={(text) => {
            if (!waiting) return sendPetText(text);
            // A Text question's answer is what its box would have held; any other form takes the words as the user's own.
            answerFromPet(waiting.session, waiting.question.id, waiting.question.form === "text" ? { text } : { words: text });
          }}
          onClose={() => setInputOpen(false)}
        />
      ) : waiting ? (
        <PetQuestion
          key={`${waiting.session}/${waiting.question.id}`}
          name={waiting.name}
          question={waiting.question}
          onAnswer={(answer) => answerFromPet(waiting.session, waiting.question.id, answer)}
          onInput={() => setInputOpen(true)}
          onDetails={() => openInMain(waiting.session)}
        />
      ) : message ? (
        <PetBubble
          key={message.id}
          text={message.text}
          onOpen={() => {
            openMainWindow();
            setMessage(null);
          }}
          onDone={() => setMessage(null)}
        />
      ) : status.activity ? (
        <PetActivity text={status.activity} />
      ) : null}
    </div>
  );
}

/** An avatar pack's rendition, mounted with @nl/stage. */
function PackView({
  look,
  cue,
  view,
  onFail,
}: {
  look: Exclude<Look, { kind: "ball" }>;
  cue: AvatarCue;
  view: { current: AvatarView | null };
  /** Called with the look's `lookId` when it cannot load. */
  onFail: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cueNow = useRef(cue);
  cueNow.current = cue;

  useEffect(() => {
    const container = box.current;
    if (!container) return;
    let cancelled = false;
    let mounted: AvatarView | null = null;
    const ready = (next: AvatarView) => {
      if (cancelled) {
        next.destroy();
        return;
      }
      mounted = next;
      view.current = next;
      next.setState(cueNow.current);
    };
    const url = (path: string) => avatarFileUrl(look.key, path);
    if (look.kind === "light") {
      ready(mountLight(container, { rendition: look.rendition, url }));
    } else {
      const loading =
        look.kind === "code"
          ? mountCode(container, { rendition: look.rendition, url })
          : mountLive2D(container, { rendition: look.rendition, url, runtimeUrl: runtimeFileUrl });
      loading.then(ready, (error: unknown) => {
        console.error(`The ${look.kind} avatar could not load:`, error);
        if (!cancelled) onFail(lookId(look));
      });
    }
    return () => {
      cancelled = true;
      mounted?.destroy();
      if (view.current === mounted) view.current = null;
    };
    // The look's kind and key name it; its rendition is a new object each
    // time the list reloads, which must not mount the avatar again.
  }, [look.kind, look.key]);

  useEffect(() => view.current?.setState(cue), [cue, view]);

  return <div ref={box} className={styles.stage} />;
}
