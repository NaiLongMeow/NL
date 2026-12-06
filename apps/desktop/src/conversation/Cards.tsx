/**
 * Cards inside the conversation: questions the character asks (UI design
 * note, section 4.13), the tasks a session dispatched, and a task it
 * received (section 4.12; S8).
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  CalendarClock,
  Check,
  ChevronRight,
  CircleX,
  Clock,
  CornerDownRight,
  Inbox,
  LoaderCircle,
  MessageCircleQuestionMark,
  Split,
  WifiOff,
  X,
} from "lucide-react";
import { useI18n } from "../i18n/I18n";
import { Button } from "@nl/ui/Button";
import { faceFor, hasFaces } from "./faces";
import { answerText } from "./format";
import {
  countByStatus,
  timeZone,
  withOffset,
  type ChoiceAnswer,
  type ChoiceQuestion,
  type ConfirmQuestion,
  type DispatchStatus,
  type DispatchedTask,
  type EitherAnswer,
  type EitherQuestion,
  type PartAnswer,
  type PartQuestion,
  type QuestionAnswer,
  type QuestionRequest,
  type ScaleAnswer,
  type ScaleQuestion,
  type SessionLink,
  type SeveralQuestion,
  type TextQuestion,
  type TimeAnswer,
  type TimePick,
  type TimeQuestion,
} from "./model";
import styles from "./Cards.module.css";

/**
 * A question the character asks in place (UI design note, section 4.13), in
 * the form the character chose: Choice, Text, Either, Confirm, Scale, Time,
 * or Several. Every form keeps the card's frame and header, a question mark
 * and "Dafeiyu asks", then the question; Confirm's title line takes the
 * question's place. The user can always answer in their own words
 * (Something else, or the composer) or skip, except that Confirm has no
 * Skip, since Not now says as much. Nothing is picked at first and no
 * button takes the default focus, so a stray Enter answers nothing. Once
 * answered, the card says how, and nothing more can be picked.
 */
export function QuestionCard({
  question,
  character,
  onAnswer,
}: {
  question: QuestionRequest;
  character: string;
  onAnswer: (answer: QuestionAnswer) => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const textId = useId();
  return (
    <section className={styles.card} data-kind="question" data-form={question.form} aria-labelledby={titleId}>
      <header className={styles.header}>
        <MessageCircleQuestionMark className={styles.questionIcon} aria-hidden />
        <h3 id={titleId} className={styles.title}>
          {t.question.title(character)}
        </h3>
      </header>
      {question.form === "confirm" ? (
        <ConfirmText question={question} character={character} />
      ) : (
        <p id={textId} className={styles.questionText}>
          {question.text}
        </p>
      )}
      {question.answer ? (
        <Answered question={question} answer={question.answer} />
      ) : (
        <Ask question={question} textId={textId} onAnswer={onAnswer} />
      )}
    </section>
  );
}

/** The input type of each kind of time; datetime-local gives a local date and time, to which the answer adds the offset. */
const TIME_INPUT: Record<TimePick, string> = { date: "date", time: "time", datetime: "datetime-local" };

/** Enter, except while an input method is composing (Chinese, Japanese), when Enter picks a candidate. */
const isEnter = (event: KeyboardEvent) => event.key === "Enter" && !event.nativeEvent.isComposing;

/** What a question waits for: its form's controls. */
function Ask({ question, textId, onAnswer }: { question: QuestionRequest; textId: string; onAnswer: (answer: QuestionAnswer) => void }) {
  switch (question.form) {
    case "choice":
      return <ChoiceAsk question={question} onAnswer={onAnswer} />;
    case "text":
      return <TextAsk question={question} labelledBy={textId} onAnswer={onAnswer} />;
    case "either":
      return (
        <>
          <EitherButtons question={question} onValue={(answer) => answer && onAnswer(answer)} />
          <OwnWords onAnswer={onAnswer} skip />
        </>
      );
    case "confirm":
      return <ConfirmAsk onAnswer={onAnswer} />;
    case "scale":
      return (
        <>
          <ScaleButtons question={question} labelledBy={textId} onValue={(answer) => answer && onAnswer(answer)} />
          <OwnWords onAnswer={onAnswer} skip />
        </>
      );
    case "time":
      return (
        <>
          <TimeControls question={question} onValue={(answer) => answer && onAnswer(answer)} />
          <OwnWords onAnswer={onAnswer} skip />
        </>
      );
    case "several":
      return <SeveralAsk question={question} onAnswer={onAnswer} />;
  }
}

/** Choice: the options, then Answer once something is picked; Skip; and the reminder that typing below answers too. */
function ChoiceAsk({ question, onAnswer }: { question: ChoiceQuestion; onAnswer: (answer: QuestionAnswer) => void }) {
  const { t } = useI18n();
  const [answer, setAnswer] = useState<ChoiceAnswer | null>(null);
  const submit = () => {
    if (answer) onAnswer(answer);
  };
  return (
    <>
      <ChoiceRows question={question} onChange={setAnswer} onEnter={submit} />
      <div className={styles.actions}>
        <Button variant="primary" disabled={!answer} onClick={submit}>
          {t.question.answer}
        </Button>
        <Button variant="ghost" onClick={() => onAnswer({ skipped: true })}>
          {t.question.skip}
        </Button>
        <span className={styles.typeBelow}>{t.question.typeBelow}</span>
      </div>
    </>
  );
}

/**
 * A Choice's options as rows, each with an optional line of detail and an
 * optional small picture: a radio button for one, a checkbox for several,
 * and Something else, which opens a box for the user's own words. Reports
 * the answer as it stands after each change, or null while there is none
 * yet; Enter in the box calls `onEnter`.
 */
function ChoiceRows({
  question,
  onChange,
  onEnter,
}: {
  question: ChoiceQuestion;
  onChange: (answer: ChoiceAnswer | null) => void;
  onEnter?: () => void;
}) {
  const { t } = useI18n();
  const group = useId();
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [otherOn, setOtherOn] = useState(false);
  const [other, setOther] = useState("");
  const kind = question.multiple ? "checkbox" : "radio";

  const change = (nextPicked: readonly string[], nextOtherOn: boolean, nextOther: string) => {
    setPicked(nextPicked);
    setOtherOn(nextOtherOn);
    setOther(nextOther);
    const words = nextOther.trim();
    const ready = nextPicked.length > 0 || (nextOtherOn && words !== "");
    onChange(ready ? { choices: [...nextPicked], ...(nextOtherOn && words ? { other: words } : {}) } : null);
  };
  const pick = (label: string) => {
    if (question.multiple) change(picked.includes(label) ? picked.filter((choice) => choice !== label) : [...picked, label], otherOn, other);
    else change([label], false, other);
  };
  const pickOther = () => {
    if (question.multiple) change(picked, !otherOn, other);
    else change([], true, other);
  };

  return (
    <fieldset className={styles.options}>
      <legend className={styles.optionsHint}>{question.multiple ? t.question.pickAny : t.question.pickOne}</legend>
      {question.options.map((option) => (
        <label key={option.label} className={styles.option}>
          <input type={kind} name={group} checked={picked.includes(option.label)} onChange={() => pick(option.label)} />
          {/* The label beside the picture names it, so a screen reader need not hear it twice. */}
          {option.image && <img className={styles.optionImage} src={option.image} alt="" />}
          <span className={styles.optionText}>
            <span>{option.label}</span>
            {option.detail && <span className={styles.optionDetail}>{option.detail}</span>}
          </span>
        </label>
      ))}
      <label className={styles.option}>
        <input type={kind} name={group} checked={otherOn} onChange={pickOther} />
        <span className={styles.optionText}>{t.question.other}</span>
      </label>
      {otherOn && (
        <input
          className={styles.otherInput}
          type="text"
          value={other}
          placeholder={t.question.otherPlaceholder}
          aria-label={t.question.otherPlaceholder}
          autoFocus
          onChange={(event) => change(picked, otherOn, event.target.value)}
          onKeyDown={(event) => {
            if (isEnter(event)) {
              event.preventDefault();
              onEnter?.();
            }
          }}
        />
      )}
    </fieldset>
  );
}

/** Text: the box, then Answer, enabled once something is typed, and Skip. */
function TextAsk({ question, labelledBy, onAnswer }: { question: TextQuestion; labelledBy: string; onAnswer: (answer: QuestionAnswer) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const words = text.trim();
  const submit = () => {
    if (words) onAnswer({ text: words });
  };
  return (
    <>
      <TextBox question={question} labelledBy={labelledBy} value={text} onChange={setText} onSubmit={submit} />
      <div className={styles.actions}>
        <Button variant="primary" disabled={!words} onClick={submit}>
          {t.question.answer}
        </Button>
        <Button variant="ghost" onClick={() => onAnswer({ skipped: true })}>
          {t.question.skip}
        </Button>
      </div>
    </>
  );
}

/** The most lines a long Text box grows to before it scrolls; it starts at three. */
const LONG_LINES = 8;

/**
 * A Text question's box: one line, where Enter answers, or, when the
 * character expects more, a box of three lines that grows to eight, where
 * Enter starts a new line and Ctrl+Enter (⌘↩ on macOS) answers. The hint
 * inside it is the character's, or "Type your answer".
 */
function TextBox({
  question,
  labelledBy,
  value,
  onChange,
  onSubmit,
}: {
  question: TextQuestion;
  labelledBy: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
}) {
  const { t } = useI18n();
  const area = useRef<HTMLTextAreaElement>(null);
  const placeholder = question.hint ?? t.question.typeAnswer;

  // Grow with the text up to eight lines, then scroll inside the box. The
  // box's rows give its starting height, which "auto" returns it to.
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    const style = getComputedStyle(element);
    const frame = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    const tallest = parseFloat(style.lineHeight) * LONG_LINES + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + frame;
    const wanted = element.scrollHeight + frame;
    if (wanted <= tallest) {
      element.style.height = `${wanted}px`;
      element.style.overflowY = "hidden";
    } else {
      element.style.height = `${tallest}px`;
      element.style.overflowY = "auto";
    }
  }, [value]);

  return question.long ? (
    <textarea
      ref={area}
      className={styles.textBox}
      rows={3}
      value={value}
      placeholder={placeholder}
      aria-labelledby={labelledBy}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (isEnter(event) && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          onSubmit?.();
        }
      }}
    />
  ) : (
    <input
      className={styles.textBox}
      type="text"
      value={value}
      placeholder={placeholder}
      aria-labelledby={labelledBy}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (isEnter(event)) {
          event.preventDefault();
          onSubmit?.();
        }
      }}
    />
  );
}

/**
 * Either's two answers as two buttons of equal weight side by side, so that
 * neither looks preferred. On its own a click answers; inside Several
 * (`select`) a click selects, and a second click takes it back.
 */
function EitherButtons({
  question,
  select = false,
  onValue,
}: {
  question: EitherQuestion;
  select?: boolean;
  onValue: (answer: EitherAnswer | null) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const click = (label: string) => {
    if (!select) return onValue({ either: label });
    const next = selected === label ? null : label;
    setSelected(next);
    onValue(next === null ? null : { either: next });
  };
  return (
    <div className={styles.pair}>
      {question.choices.map((label) => (
        <Button key={label} className={styles.pairButton} aria-pressed={select ? selected === label : undefined} onClick={() => click(label)}>
          {label}
        </Button>
      ))}
    </div>
  );
}

/**
 * A Scale's row of buttons from `from` to `to`, numbered, or for a mood of
 * 1 to 5 faces, each named "3 of 5", with the character's words for the two
 * ends under the first and the last. On its own a click answers; inside
 * Several (`select`) a click selects.
 */
function ScaleButtons({
  question,
  labelledBy,
  select = false,
  onValue,
}: {
  question: ScaleQuestion;
  labelledBy: string;
  select?: boolean;
  onValue: (answer: ScaleAnswer | null) => void;
}) {
  const { t } = useI18n();
  const endsId = useId();
  const [selected, setSelected] = useState<number | null>(null);
  const faces = hasFaces(question);
  const values = Array.from({ length: question.to - question.from + 1 }, (_, index) => question.from + index);
  const click = (value: number) => {
    if (!select) return onValue({ scale: value });
    const next = selected === value ? null : value;
    setSelected(next);
    onValue(next === null ? null : { scale: next });
  };
  return (
    <div className={styles.scale}>
      <div
        role="group"
        className={styles.scaleButtons}
        data-faces={faces || undefined}
        aria-labelledby={labelledBy}
        aria-describedby={question.low || question.high ? endsId : undefined}
      >
        {values.map((value) => {
          const Face = faces ? faceFor(value) : undefined;
          return (
            <Button
              key={value}
              aria-label={t.question.scaleValue(value, question.to)}
              aria-pressed={select ? selected === value : undefined}
              onClick={() => click(value)}
            >
              {Face ? <Face aria-hidden /> : value}
            </Button>
          );
        })}
      </div>
      {(question.low || question.high) && (
        <p id={endsId} className={styles.scaleEnds}>
          <span>{question.low}</span>
          <span>{question.high}</span>
        </p>
      )}
    </div>
  );
}

/**
 * A Time question's quick picks as chips, and "Pick a time…", which opens a
 * date, time, or date and time field with the system's picker, then Answer.
 * On its own a chip answers; inside Several (`select`) a chip or a picked
 * time selects. The answer carries the user's time zone.
 */
function TimeControls({
  question,
  select = false,
  onValue,
}: {
  question: TimeQuestion;
  select?: boolean;
  onValue: (answer: TimeAnswer | null) => void;
}) {
  const { t } = useI18n();
  const [picking, setPicking] = useState(false);
  const [input, setInput] = useState("");
  const [chip, setChip] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const fromInput = (value: string): TimeAnswer => ({ time: question.pick === "datetime" ? withOffset(value) : value, zone: timeZone() });

  // Opening the field follows the click on Pick a time…, which lets it show
  // the system's picker at once. A webview without a picker for the field,
  // or one that refuses to show it, leaves the field focused to type in.
  useEffect(() => {
    if (!picking) return;
    try {
      field.current?.showPicker?.();
    } catch {
      // The field stays, without the picker.
    }
  }, [picking]);

  const clickChip = (value: string) => {
    if (!select) return onValue({ time: value, zone: timeZone() });
    const next = chip === value ? null : value;
    setChip(next);
    setInput("");
    onValue(next === null ? null : { time: next, zone: timeZone() });
  };
  const changeInput = (value: string) => {
    setInput(value);
    if (!select) return;
    setChip(null);
    onValue(value ? fromInput(value) : null);
  };

  return (
    <>
      <div className={styles.chips}>
        {question.suggestions?.map((suggestion) => (
          <Button key={suggestion.value} size="sm" aria-pressed={select ? chip === suggestion.value : undefined} onClick={() => clickChip(suggestion.value)}>
            {suggestion.label}
          </Button>
        ))}
        <Button variant="ghost" size="sm" icon={<CalendarClock aria-hidden />} aria-expanded={picking} onClick={() => setPicking(!picking)}>
          {t.question.pickTime}
        </Button>
      </div>
      {picking && (
        <div className={styles.inline}>
          <input
            ref={field}
            className={styles.otherInput}
            type={TIME_INPUT[question.pick]}
            value={input}
            aria-label={t.question.pickTime}
            autoFocus
            onChange={(event) => changeInput(event.target.value)}
            onKeyDown={(event) => {
              if (!select && input && isEnter(event)) {
                event.preventDefault();
                onValue(fromInput(input));
              }
            }}
          />
          {!select && (
            <Button variant="primary" disabled={!input} onClick={() => onValue(fromInput(input))}>
              {t.question.answer}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Confirm's answer: "Don't ask me about this again", then Go ahead and Not
 * now, of equal weight, as Either's are; and Something else. The box goes
 * to the character with the answer, and nothing else reads it (product
 * rule 11).
 */
function ConfirmAsk({ onAnswer }: { onAnswer: (answer: QuestionAnswer) => void }) {
  const { t } = useI18n();
  const [dontAskAgain, setDontAskAgain] = useState(false);
  return (
    <>
      <label className={styles.check}>
        <input type="checkbox" checked={dontAskAgain} onChange={(event) => setDontAskAgain(event.target.checked)} />
        {t.question.dontAskAgain}
      </label>
      <div className={styles.pair}>
        <Button className={styles.pairButton} onClick={() => onAnswer({ confirm: "go", dontAskAgain })}>
          {t.question.goAhead}
        </Button>
        <Button className={styles.pairButton} onClick={() => onAnswer({ confirm: "not-now", dontAskAgain })}>
          {t.question.notNow}
        </Button>
      </div>
      <OwnWords onAnswer={onAnswer} />
    </>
  );
}

/**
 * Confirm's text, in the place of the question: what the character wants to
 * do and on which device, why it asks, and Show arguments, which reveals the
 * tool call it means to make.
 */
function ConfirmText({ question, character }: { question: ConfirmQuestion; character: string }) {
  const { t } = useI18n();
  const [showArguments, setShowArguments] = useState(false);
  const argumentsId = useId();
  return (
    <>
      <p className={styles.questionText}>{t.question.wants(character, question.action, question.device)}</p>
      {question.reason && <p className={styles.why}>{question.reason}</p>}
      {question.arguments && (
        <>
          <button
            type="button"
            className={styles.disclosure}
            aria-expanded={showArguments}
            aria-controls={argumentsId}
            onClick={() => setShowArguments(!showArguments)}
          >
            <ChevronRight aria-hidden />
            {showArguments ? t.question.hideArguments : t.question.showArguments}
          </button>
          {showArguments && (
            <pre className={styles.code} id={argumentsId}>
              {question.arguments}
            </pre>
          )}
        </>
      )}
    </>
  );
}

/**
 * "Something else…", which opens a box for the user's own words with
 * Answer, beside Skip unless the form has none (Confirm).
 */
function OwnWords({ onAnswer, skip = false }: { onAnswer: (answer: QuestionAnswer) => void; skip?: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const text = words.trim();
  const submit = () => {
    if (text) onAnswer({ words: text });
  };
  return (
    <>
      <div className={styles.more}>
        <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t.question.somethingElse}
        </Button>
        {skip && (
          <Button variant="ghost" size="sm" onClick={() => onAnswer({ skipped: true })}>
            {t.question.skip}
          </Button>
        )}
      </div>
      {open && (
        <div className={styles.inline}>
          <input
            className={styles.otherInput}
            type="text"
            value={words}
            placeholder={t.question.otherPlaceholder}
            aria-label={t.question.otherPlaceholder}
            autoFocus
            onChange={(event) => setWords(event.target.value)}
            onKeyDown={(event) => {
              if (isEnter(event)) {
                event.preventDefault();
                submit();
              }
            }}
          />
          <Button variant="primary" disabled={!text} onClick={submit}>
            {t.question.answer}
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * Several: each question under its label, in its own form, where a click
 * selects rather than answers; one Answer for all, enabled once any has an
 * answer, where a question left blank counts as skipped; and Skip all.
 */
function SeveralAsk({ question, onAnswer }: { question: SeveralQuestion; onAnswer: (answer: QuestionAnswer) => void }) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState<readonly (PartAnswer | null)[]>(() => question.questions.map(() => null));
  const set = (index: number, answer: PartAnswer | null) => setAnswers((before) => before.map((value, at) => (at === index ? answer : value)));
  const ready = answers.some((answer) => answer !== null);
  return (
    <>
      {question.questions.map(({ label, question: part }, index) => (
        <Part key={index} label={label} question={part} onChange={(answer) => set(index, answer)} />
      ))}
      <div className={styles.actions}>
        <Button variant="primary" disabled={!ready} onClick={() => onAnswer({ parts: [...answers] })}>
          {t.question.answer}
        </Button>
        <Button variant="ghost" onClick={() => onAnswer({ skipped: true })}>
          {t.question.skipAll}
        </Button>
      </div>
    </>
  );
}

/** One question of Several: its label as a small heading, the question, and its form's controls. */
function Part({ label, question, onChange }: { label: string; question: PartQuestion; onChange: (answer: PartAnswer | null) => void }) {
  const labelId = useId();
  const textId = useId();
  const [text, setText] = useState("");
  let controls: ReactNode;
  switch (question.form) {
    case "choice":
      controls = <ChoiceRows question={question} onChange={onChange} />;
      break;
    case "text":
      controls = (
        <TextBox
          question={question}
          labelledBy={textId}
          value={text}
          onChange={(value) => {
            setText(value);
            onChange(value.trim() ? { text: value.trim() } : null);
          }}
        />
      );
      break;
    case "either":
      controls = <EitherButtons question={question} select onValue={onChange} />;
      break;
    case "scale":
      controls = <ScaleButtons question={question} labelledBy={textId} select onValue={onChange} />;
      break;
    case "time":
      controls = <TimeControls question={question} select onValue={onChange} />;
      break;
  }
  return (
    <div className={styles.part} role="group" aria-labelledby={labelId}>
      <h4 id={labelId} className={styles.partLabel}>
        {label}
      </h4>
      <p id={textId} className={styles.partText}>
        {question.text}
      </p>
      {controls}
    </div>
  );
}

/**
 * An answered question: "Your answer: …" with the options, words, value,
 * or time; Confirm's "You said go ahead", with "and not to ask about this
 * again" when the box was ticked; each of Several's labels with its answer;
 * or that the user skipped.
 */
function Answered({ question, answer }: { question: QuestionRequest; answer: QuestionAnswer }) {
  const { t, locale } = useI18n();
  if ("skipped" in answer) {
    return (
      <p className={styles.decision}>
        <X aria-hidden />
        {question.form === "several" ? t.question.skippedAll : t.question.skipped}
      </p>
    );
  }
  if ("confirm" in answer) {
    return (
      <p className={styles.decision} data-decision={answer.confirm}>
        {answer.confirm === "go" ? <Check aria-hidden /> : <X aria-hidden />}
        {(answer.confirm === "go" ? t.question.saidGoAhead : t.question.saidNotNow) + (answer.dontAskAgain ? t.question.notAgain : "")}
      </p>
    );
  }
  if ("parts" in answer) {
    if (question.form !== "several") return null;
    return (
      <dl className={styles.partAnswers}>
        {question.questions.map(({ label, question: part }, index) => {
          const given = answer.parts[index];
          return (
            <div key={index}>
              <dt>{label}</dt>
              <dd data-skipped={given ? undefined : true}>{given ? answerText(part, given, t, locale) : t.question.partSkipped}</dd>
            </div>
          );
        })}
      </dl>
    );
  }
  const Icon = "scale" in answer && question.form === "scale" && hasFaces(question) ? faceFor(answer.scale) : Check;
  return (
    <p className={styles.decision}>
      <Icon aria-hidden />
      <span className={styles.answerText}>{t.question.answered(answerText(question, answer, t, locale))}</span>
    </p>
  );
}

/** The icon of each dispatch status: quiet for running and done, warning for what waits on the user. */
function StatusIcon({ status }: { status: DispatchStatus }) {
  switch (status) {
    case "queued":
      return <Clock aria-hidden />;
    case "running":
      return (
        <span className={styles.spin}>
          <LoaderCircle aria-hidden />
        </span>
      );
    case "question":
      return <MessageCircleQuestionMark aria-hidden />;
    case "device":
      return <WifiOff aria-hidden />;
    case "done":
      return <Check aria-hidden />;
    case "failed":
      return <CircleX aria-hidden />;
  }
}

const STATUS_ORDER: readonly DispatchStatus[] = ["running", "question", "device", "queued", "done", "failed"];

/**
 * The tasks a session handed out (UI design note, section 4.12): each row
 * names the task, the session it went to (marked New when the harness
 * started it, or kept in this session), and its live status, and opens that
 * session. The footer says the tasks outlive this session.
 */
export function DispatchCard({ tasks, onOpenSession }: { tasks: DispatchedTask[]; onOpenSession: (id: string) => void }) {
  const { t } = useI18n();
  const titleId = useId();
  const counts = countByStatus(tasks);
  return (
    <section className={styles.card} data-kind="dispatch" aria-labelledby={titleId}>
      <header className={styles.header}>
        <Split className={styles.dispatchIcon} aria-hidden />
        <h3 id={titleId} className={styles.title}>
          {t.dispatch.title(tasks.length)}
        </h3>
        <span className={styles.meta}>
          {STATUS_ORDER.filter((status) => counts[status]).map((status) => t.dispatch.count[status](counts[status]!)).join(" · ")}
        </span>
      </header>
      <ul className={styles.tasks}>
        {tasks.map((task) => (
          <li key={task.id} className={styles.task} data-status={task.status}>
            <span className={styles.taskStatus} title={t.dispatch.status[task.status]}>
              <StatusIcon status={task.status} />
              <span className={styles.visuallyHidden}>{t.dispatch.status[task.status]}</span>
            </span>
            <span className={styles.taskTitle}>{task.title}</span>
            {task.session ? (
              <button
                type="button"
                className={styles.taskTarget}
                aria-label={t.dispatch.open(task.session.title)}
                onClick={() => onOpenSession(task.session!.id)}
              >
                <CornerDownRight aria-hidden />
                <span className={styles.targetTitle}>{task.session.title}</span>
                {task.session.created && <span className={styles.badge}>{t.dispatch.created}</span>}
                <span className={styles.targetWhere}>
                  {task.session.kind === "shared" ? t.dispatch.shared : task.session.device}
                </span>
              </button>
            ) : (
              <span className={styles.taskKept}>{t.dispatch.kept}</span>
            )}
            {task.note && <span className={styles.taskNote}>{task.note}</span>}
          </li>
        ))}
      </ul>
      <p className={styles.footer}>{t.dispatch.footer}</p>
    </section>
  );
}

/**
 * A task this session received from another (UI design note, section 4.12),
 * in the dispatcher's words, with a link to the session it came from.
 */
export function ReceivedCard({ text, from, onOpenSession }: { text: string; from: SessionLink; onOpenSession: (id: string) => void }) {
  const { t } = useI18n();
  const titleId = useId();
  return (
    <section className={styles.received} aria-labelledby={titleId}>
      <header className={styles.header}>
        <Inbox className={styles.receivedIcon} aria-hidden />
        <h3 id={titleId} className={styles.title}>
          {t.received.title}
        </h3>
        <button type="button" className={styles.fromLink} onClick={() => onOpenSession(from.id)}>
          {from.archived ? `${t.received.from(from.title)} · ${t.received.archived}` : t.received.from(from.title)}
        </button>
      </header>
      <p className={styles.receivedText}>{text}</p>
    </section>
  );
}
