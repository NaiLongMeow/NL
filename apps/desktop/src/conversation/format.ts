/** Formatting shared by the conversation's blocks and cards. */

import type { Locale, Messages } from "../i18n/messages";
import type { PartAnswer, PartQuestion, QuestionRequest, TimeAnswer, WordsAnswer } from "./model";

/**
 * A span of minutes as the idle setting and countdown show it: minutes under
 * an hour ("26 min"), hours up to a day ("24 hours"), days above ("3 days"),
 * rounded to the nearest whole unit.
 */
export function formatSpan(minutes: number, t: Messages): string {
  if (minutes < 60) return t.time.spanMinutes(minutes);
  if (minutes <= 24 * 60) return t.time.spanHours(Math.round(minutes / 60));
  return t.time.spanDays(Math.round(minutes / (24 * 60)));
}

/**
 * A duration as the rows show it: one decimal under ten seconds ("1.2 s"),
 * whole seconds under a minute ("42 s"), minutes and seconds above ("1:12").
 */
export function formatDuration(milliseconds: number, t: Messages): string {
  const seconds = milliseconds / 1000;
  if (seconds < 10) return t.time.seconds(Math.round(seconds * 10) / 10);
  if (seconds < 60) return t.time.seconds(Math.round(seconds));
  const whole = Math.round(seconds);
  return t.time.minutes(Math.floor(whole / 60), whole % 60);
}

/**
 * A question as one line, where a surface has room for no more, such as the
 * pet and notifications: the question, or for Confirm its title line.
 */
export function questionLine(question: QuestionRequest, name: string, t: Messages): string {
  return question.form === "confirm" ? t.question.wants(name, question.action, question.device) : question.text;
}

const DATE: Intl.DateTimeFormatOptions = { weekday: "short", year: "numeric", month: "short", day: "numeric" };
/** The 24-hour clock in both languages, as the interface writes times everywhere else ("09:31"). */
const CLOCK: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

/**
 * A time answer in the app's locale (UI design note, section 4.13): a date
 * with its weekday ("Sat, Jan 9, 2027"), a time ("21:00"), or both, the
 * latter in the time zone the user answered in.
 */
export function formatTime(answer: TimeAnswer, locale: Locale): string {
  const { time, zone } = answer;
  // A date or a time alone is a calendar value without a zone: formatted as
  // UTC, it shows as written, whatever zone this computer is in now.
  if (/^\d{4}-\d{2}-\d{2}$/.test(time)) {
    return new Intl.DateTimeFormat(locale, { ...DATE, timeZone: "UTC" }).format(new Date(`${time}T00:00Z`));
  }
  if (/^\d{2}:\d{2}$/.test(time)) {
    return new Intl.DateTimeFormat(locale, { ...CLOCK, timeZone: "UTC" }).format(new Date(`1970-01-01T${time}Z`));
  }
  return new Intl.DateTimeFormat(locale, { ...DATE, ...CLOCK, timeZone: zone }).format(new Date(time));
}

/**
 * An answer in words, as the answered card says it ("Your answer: …"):
 * the options picked, the user's words, the value chosen, or the time. A
 * scale's value is "4 of 5".
 */
export function answerText(question: QuestionRequest | PartQuestion, answer: PartAnswer | WordsAnswer, t: Messages, locale: Locale): string {
  if ("choices" in answer) return [...answer.choices, ...(answer.other ? [answer.other] : [])].join(t.question.separator);
  if ("text" in answer) return answer.text;
  if ("either" in answer) return answer.either;
  if ("words" in answer) return answer.words;
  if ("scale" in answer) return t.question.scaleValue(answer.scale, question.form === "scale" ? question.to : answer.scale);
  return formatTime(answer, locale);
}
