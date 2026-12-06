/**
 * What shows beside the pet besides its message bubbles (UI design note,
 * section 6), in the same place at the top of the pet's window:
 *
 * - the input, a one line field that a click on the pet or the menu's Say
 *   something opens; Enter sends to this device's most recently active
 *   session, or a new one, and Esc or leaving it closes it. While the
 *   session the pet follows waits for an answer, the input says "Answer
 *   Dafeiyu", and what is sent answers the question (section 4.13);
 * - a question the session the pet follows waits on, as a small card that
 *   answers the forms it can show (PetQuestion);
 * - the activity line, a short line saying what the character is doing.
 *
 * They take the pointer for themselves, so that pressing them never drags
 * the pet or makes it play.
 */

import { useState, type ReactNode, type SyntheticEvent } from "react";
import { useI18n } from "../i18n/I18n";
import { faceFor, hasFaces } from "../conversation/faces";
import { questionLine } from "../conversation/format";
import type { QuestionAnswer, QuestionRequest } from "../conversation/model";
import styles from "./PetPanels.module.css";

/** Keeps a panel's pointer events from reaching the pet under it. */
const own = {
  onMouseDown: (event: SyntheticEvent) => event.stopPropagation(),
  onClick: (event: SyntheticEvent) => event.stopPropagation(),
  onDoubleClick: (event: SyntheticEvent) => event.stopPropagation(),
};

export function PetInput({
  placeholder,
  onSend,
  onClose,
}: {
  /** What the empty field says: "Say something…", or "Answer Dafeiyu" while a question waits. */
  placeholder?: string;
  onSend: (text: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const label = placeholder ?? t.pet.input;
  return (
    <form
      className={styles.panel}
      {...own}
      onSubmit={(event) => {
        event.preventDefault();
        const words = text.trim();
        if (words) onSend(words);
        onClose();
      }}
    >
      <input
        className={styles.input}
        aria-label={label}
        placeholder={label}
        value={text}
        autoFocus
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
        onBlur={onClose}
      />
      <span className={styles.hint}>{t.pet.inputHint}</span>
    </form>
  );
}

/**
 * A question beside the pet (UI design note, sections 4.13 and 6), as the
 * small card the approval used to have: the question, or for Confirm its
 * title line, and what the pet can answer with.
 *
 * - Either and Confirm: their two buttons (Confirm without its box), and
 *   Details, which opens the session in the main window.
 * - A Choice of one answer among up to three: the options as buttons, and
 *   Details. A Scale of five steps: its row, and Details.
 * - Text: Answer, which opens the pet's input, and Details.
 * - Every other form: Answer, which opens the session in the main window.
 */
export function PetQuestion({
  name,
  question,
  onAnswer,
  onInput,
  onDetails,
}: {
  name: string;
  question: QuestionRequest;
  onAnswer: (answer: QuestionAnswer) => void;
  /** Opens the pet's input, which then answers the question. */
  onInput: () => void;
  /** Opens the session in the main window. */
  onDetails: () => void;
}) {
  const { t } = useI18n();
  const line = questionLine(question, name, t);
  const details = (
    <button type="button" className={styles.link} onClick={onDetails}>
      {t.pet.details}
    </button>
  );

  // The answers that fit the card as buttons, each answering in one click:
  // Either's two, Confirm's Go ahead and Not now, or a short Choice's
  // options. They share one row that wraps, with Details at its end, which
  // keeps the card short enough to leave the character in view.
  const answers: [string, QuestionAnswer][] | undefined =
    question.form === "either"
      ? question.choices.map((label) => [label, { either: label }])
      : question.form === "confirm"
        ? [
            [t.question.goAhead, { confirm: "go", dontAskAgain: false }],
            [t.question.notNow, { confirm: "not-now", dontAskAgain: false }],
          ]
        : question.form === "choice" && !question.multiple && question.options.length <= 3
          ? question.options.map((option) => [option.label, { choices: [option.label] }])
          : undefined;

  let body: ReactNode;
  if (answers) {
    body = (
      <div className={styles.buttons}>
        {answers.map(([label, answer]) => (
          <button key={label} type="button" className={styles.button} onClick={() => onAnswer(answer)}>
            {label}
          </button>
        ))}
        {details}
      </div>
    );
  } else if (question.form === "scale" && question.to - question.from === 4) {
    const faces = hasFaces(question);
    const values = Array.from({ length: 5 }, (_, index) => question.from + index);
    body = (
      <>
        <div className={styles.scale} role="group" aria-label={line}>
          {values.map((value) => {
            const Face = faces ? faceFor(value) : undefined;
            return (
              <button
                key={value}
                type="button"
                className={styles.button}
                aria-label={t.question.scaleValue(value, question.to)}
                onClick={() => onAnswer({ scale: value })}
              >
                {Face ? <Face aria-hidden /> : value}
              </button>
            );
          })}
        </div>
        <div className={styles.buttons}>{details}</div>
      </>
    );
  } else {
    body = (
      <div className={styles.buttons}>
        <button type="button" className={styles.primary} onClick={question.form === "text" ? onInput : onDetails}>
          {t.question.answer}
        </button>
        {question.form === "text" && details}
      </div>
    );
  }

  return (
    <section className={styles.panel} aria-label={t.question.title(name)} data-form={question.form} {...own}>
      <p className={styles.text}>{line}</p>
      {body}
    </section>
  );
}

export function PetActivity({ text }: { text: string }) {
  return (
    <div className={styles.activity} role="status">
      <span className={styles.dot} aria-hidden />
      {text}
    </div>
  );
}
