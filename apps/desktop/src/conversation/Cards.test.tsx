import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18n";
import { catalogs, en, zhCN, type Locale } from "../i18n/messages";
import { QuestionCard } from "./Cards";
import type { QuestionAnswer, QuestionRequest } from "./model";

/** Renders a question card and returns it, with the spy that receives its answer. */
function ask(question: QuestionRequest, { locale = "en", character = "Dafeiyu" }: { locale?: Locale; character?: string } = {}) {
  const onAnswer = vi.fn<(answer: QuestionAnswer) => void>();
  const { unmount } = render(
    <I18nProvider initial={locale}>
      <QuestionCard character={character} question={question} onAnswer={onAnswer} />
    </I18nProvider>,
  );
  const card = screen.getByRole("region", { name: catalogs[locale].question.title(character) });
  return { card, onAnswer, unmount };
}

/** The text of the element an element's aria-describedby names. */
const description = (element: HTMLElement) => document.getElementById(element.getAttribute("aria-describedby") ?? "")?.textContent;

const choice: QuestionRequest = {
  id: "q",
  form: "choice",
  text: "Which card should go with the book?",
  options: [
    { label: "Balloons", image: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E" },
    { label: "A cat with a cake", image: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E" },
  ],
};
const text: QuestionRequest = { id: "q", form: "text", text: "Who's coming along?" };
const long: QuestionRequest = { id: "q", form: "text", text: "What was the best part of today?", long: true, hint: "A sentence or two is plenty" };
const either: QuestionRequest = { id: "q", form: "either", text: "Hotpot or sushi?", choices: ["Hotpot", "Sushi"] };
const confirm: QuestionRequest = {
  id: "q",
  form: "confirm",
  action: "delete 12 old installers",
  device: "My laptop",
  reason: "They can't be brought back once deleted.",
  arguments: 'Files.Delete({ "files": 12 })',
};
const mood: QuestionRequest = { id: "q", form: "scale", text: "How are you feeling?", from: 1, to: 5, faces: true, low: "Exhausted", high: "Full of energy" };
const rating: QuestionRequest = { id: "q", form: "scale", text: "How was today, from 0 to 10?", from: 0, to: 10 };
const reminder: QuestionRequest = {
  id: "q",
  form: "time",
  text: "When should I remind you?",
  pick: "datetime",
  suggestions: [{ label: "Tonight 21:00", value: "2026-12-08T21:00+08:00" }],
};
const several: QuestionRequest = {
  id: "q",
  form: "several",
  text: "A few quick ones before bed",
  questions: [
    { label: "Dinner", question: { form: "either", text: "Have you had dinner?", choices: ["Yes", "Not yet"] } },
    { label: "Tomorrow", question: { form: "text", text: "Anything on tomorrow?" } },
    { label: "Bed", question: { form: "time", text: "When are you going to bed?", pick: "time", suggestions: [{ label: "23:00", value: "23:00" }] } },
  ],
};

describe("QuestionCard", () => {
  it("asks in every form with nothing picked and nothing focused, so a stray Enter answers nothing", async () => {
    const user = userEvent.setup();
    for (const question of [choice, text, long, either, confirm, mood, rating, reminder, several]) {
      const { card, onAnswer, unmount } = ask(question);
      expect(card.dataset.form).toBe(question.form);
      expect(card.contains(document.activeElement), question.form).toBe(false);
      await user.keyboard("{Enter}");
      expect(onAnswer, question.form).not.toHaveBeenCalled();
      for (const button of within(card).queryAllByRole("button", { name: en.question.answer })) expect(button).toHaveProperty("disabled", true);
      unmount();
    }
  });

  it("offers Something else… and Skip beside Either, Scale, and Time, and Something else… without Skip beside Confirm", async () => {
    const user = userEvent.setup();
    for (const question of [either, mood, reminder, confirm]) {
      const { card, onAnswer, unmount } = ask(question);
      const more = within(card).getByRole("button", { name: en.question.somethingElse });
      const skip = within(card).queryByRole("button", { name: en.question.skip });
      expect(Boolean(skip), question.form).toBe(question.form !== "confirm");
      expect(more.getAttribute("aria-expanded")).toBe("false");
      await user.click(more);
      expect(more.getAttribute("aria-expanded")).toBe("true");
      const box = within(card).getByRole("textbox", { name: en.question.otherPlaceholder });
      expect(document.activeElement).toBe(box);
      const answer = within(card).getByRole("button", { name: en.question.answer });
      await user.type(box, "   ");
      expect(answer).toHaveProperty("disabled", true);
      await user.type(box, "Ask me again after lunch{Enter}");
      expect(onAnswer, question.form).toHaveBeenCalledWith({ words: "Ask me again after lunch" });
      unmount();
    }
  });

  describe("Choice", () => {
    it("picks one option, and shows each option's picture beside the label that names it", async () => {
      const user = userEvent.setup();
      const { card, onAnswer } = ask(choice);
      expect(within(card).getByText(en.question.pickOne)).toBeTruthy();
      const pictures = card.querySelectorAll("img");
      expect([...pictures].map((picture) => picture.getAttribute("alt"))).toEqual(["", ""]);
      await user.click(within(card).getByRole("radio", { name: "A cat with a cake" }));
      await user.click(within(card).getByRole("button", { name: en.question.answer }));
      expect(onAnswer).toHaveBeenCalledWith({ choices: ["A cat with a cake"] });
    });

    it("lets the user pick several options and add their own words when the question allows it", async () => {
      const user = userEvent.setup();
      const { onAnswer } = ask({
        id: "q",
        form: "choice",
        text: "Which snacks?",
        multiple: true,
        options: [{ label: "Crisps" }, { label: "Fruit" }, { label: "Nuts" }],
      });
      expect(screen.getByText(en.question.pickAny)).toBeTruthy();
      await user.click(screen.getByRole("checkbox", { name: "Fruit" }));
      await user.click(screen.getByRole("checkbox", { name: "Crisps" }));
      await user.click(screen.getByRole("checkbox", { name: "Fruit" }));
      await user.click(screen.getByRole("checkbox", { name: "Nuts" }));
      await user.click(screen.getByRole("checkbox", { name: en.question.other }));
      await user.type(screen.getByRole("textbox", { name: en.question.otherPlaceholder }), "Tea");
      await user.click(screen.getByRole("button", { name: en.question.answer }));
      expect(onAnswer).toHaveBeenCalledWith({ choices: ["Crisps", "Nuts"], other: "Tea" });
    });
  });

  describe("Text", () => {
    it("answers a one-line box with Enter, once something is typed, but not while an input method is composing", async () => {
      const user = userEvent.setup();
      const { card, onAnswer } = ask(text);
      const box = within(card).getByRole("textbox", { name: "Who's coming along?" });
      expect(box.getAttribute("placeholder")).toBe(en.question.typeAnswer);
      expect(within(card).queryByRole("button", { name: en.question.somethingElse })).toBeNull();
      const answer = within(card).getByRole("button", { name: en.question.answer });
      await user.type(box, "  {Enter}");
      expect(answer).toHaveProperty("disabled", true);
      fireEvent.change(box, { target: { value: "Mia and Leo" } });
      fireEvent.keyDown(box, { key: "Enter", isComposing: true });
      expect(onAnswer).not.toHaveBeenCalled();
      fireEvent.keyDown(box, { key: "Enter" });
      expect(onAnswer).toHaveBeenCalledWith({ text: "Mia and Leo" });
    });

    it("starts a new line with Enter in a longer box, and answers with Ctrl+Enter or ⌘↩", async () => {
      const user = userEvent.setup();
      for (const modifier of ["Control", "Meta"]) {
        const { card, onAnswer, unmount } = ask(long);
        const box = within(card).getByRole("textbox", { name: "What was the best part of today?" });
        expect(box.tagName).toBe("TEXTAREA");
        expect(box.getAttribute("placeholder")).toBe("A sentence or two is plenty");
        await user.type(box, "The walk by the lake.{Enter}And the dumplings.");
        expect(onAnswer).not.toHaveBeenCalled();
        await user.keyboard(`{${modifier}>}{Enter}{/${modifier}}`);
        expect(onAnswer).toHaveBeenCalledWith({ text: "The walk by the lake.\nAnd the dumplings." });
        unmount();
      }
    });

    it("skips", async () => {
      const user = userEvent.setup();
      const { card, onAnswer } = ask(text);
      await user.click(within(card).getByRole("button", { name: en.question.skip }));
      expect(onAnswer).toHaveBeenCalledWith({ skipped: true });
    });
  });

  it("answers Either with one click on either of its two buttons", async () => {
    const user = userEvent.setup();
    const { card, onAnswer } = ask(either);
    const hotpot = within(card).getByRole("button", { name: "Hotpot" });
    expect(hotpot.hasAttribute("aria-pressed")).toBe(false);
    await user.click(within(card).getByRole("button", { name: "Sushi" }));
    expect(onAnswer).toHaveBeenCalledWith({ either: "Sushi" });
  });

  describe("Confirm", () => {
    it("says what the character wants to do and why, and shows the tool call on request", async () => {
      const user = userEvent.setup();
      const { card } = ask(confirm);
      expect(within(card).getByText(en.question.wants("Dafeiyu", "delete 12 old installers", "My laptop"))).toBeTruthy();
      expect(within(card).getByText("They can't be brought back once deleted.")).toBeTruthy();
      expect(within(card).queryByText(/Files\.Delete/)).toBeNull();
      const show = within(card).getByRole("button", { name: en.question.showArguments });
      expect(show.getAttribute("aria-expanded")).toBe("false");
      await user.click(show);
      expect(show.getAttribute("aria-expanded")).toBe("true");
      expect(show.textContent).toBe(en.question.hideArguments);
      expect(document.getElementById(show.getAttribute("aria-controls")!)?.textContent).toBe('Files.Delete({ "files": 12 })');
    });

    it("answers with Go ahead or Not now, which carry the box Don't ask me about this again", async () => {
      const user = userEvent.setup();
      const first = ask(confirm);
      await user.click(within(first.card).getByRole("button", { name: en.question.goAhead }));
      expect(first.onAnswer).toHaveBeenCalledWith({ confirm: "go", dontAskAgain: false });
      first.unmount();

      const second = ask(confirm);
      await user.click(within(second.card).getByRole("checkbox", { name: en.question.dontAskAgain }));
      await user.click(within(second.card).getByRole("button", { name: en.question.notNow }));
      expect(second.onAnswer).toHaveBeenCalledWith({ confirm: "not-now", dontAskAgain: true });
    });

    it("reads in Chinese", () => {
      const { card } = ask({ ...confirm, action: "删除 12 个旧安装包", device: "我的笔记本" }, { locale: "zh-CN", character: "大肥鱼" });
      expect(within(card).getByText("大肥鱼想在我的笔记本上删除 12 个旧安装包")).toBeTruthy();
      for (const name of [zhCN.question.goAhead, zhCN.question.notNow, zhCN.question.showArguments, zhCN.question.somethingElse]) {
        expect(within(card).getByRole("button", { name })).toBeTruthy();
      }
      expect(within(card).getByRole("checkbox", { name: zhCN.question.dontAskAgain })).toBeTruthy();
    });
  });

  describe("Scale", () => {
    it("shows a mood as five faces, each named, with the character's words for the ends; one click answers", async () => {
      const user = userEvent.setup();
      const { card, onAnswer } = ask(mood);
      const row = within(card).getByRole("group", { name: "How are you feeling?" });
      const faces = within(row).getAllByRole("button");
      expect(faces.map((face) => face.getAttribute("aria-label"))).toEqual(["1 of 5", "2 of 5", "3 of 5", "4 of 5", "5 of 5"]);
      for (const face of faces) {
        expect(face.querySelector("svg")).toBeTruthy();
        expect(face.textContent).toBe("");
      }
      expect(description(row)).toBe("ExhaustedFull of energy");
      await user.click(within(row).getByRole("button", { name: "4 of 5" }));
      expect(onAnswer).toHaveBeenCalledWith({ scale: 4 });
    });

    it("numbers a scale of 0 to 10", async () => {
      const user = userEvent.setup();
      const { card, onAnswer } = ask(rating);
      const row = within(card).getByRole("group", { name: "How was today, from 0 to 10?" });
      expect(within(row).getAllByRole("button").map((button) => button.textContent)).toEqual(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
      expect(row.hasAttribute("aria-describedby")).toBe(false);
      await user.click(within(row).getByRole("button", { name: "0 of 10" }));
      expect(onAnswer).toHaveBeenCalledWith({ scale: 0 });
    });

    it("names the values the Chinese way", () => {
      const { card } = ask(mood, { locale: "zh-CN", character: "大肥鱼" });
      expect(within(card).getByRole("button", { name: "4/5" })).toBeTruthy();
    });
  });

  describe("Time", () => {
    it("answers with a quick pick in one click, with the user's time zone", async () => {
      process.env.TZ = "Asia/Shanghai";
      const user = userEvent.setup();
      const { card, onAnswer } = ask(reminder);
      await user.click(within(card).getByRole("button", { name: "Tonight 21:00" }));
      expect(onAnswer).toHaveBeenCalledWith({ time: "2026-12-08T21:00+08:00", zone: "Asia/Shanghai" });
    });

    it("picks a date and time with the system's picker, then answers with its offset on that day", async () => {
      process.env.TZ = "America/New_York";
      const showPicker = vi.fn();
      Object.defineProperty(HTMLInputElement.prototype, "showPicker", { configurable: true, value: showPicker });
      try {
        const user = userEvent.setup();
        const { card, onAnswer } = ask(reminder);
        const pick = within(card).getByRole("button", { name: en.question.pickTime });
        await user.click(pick);
        expect(pick.getAttribute("aria-expanded")).toBe("true");
        const field = within(card).getByLabelText(en.question.pickTime, { selector: "input" });
        expect(field.getAttribute("type")).toBe("datetime-local");
        expect(showPicker).toHaveBeenCalledTimes(1);
        const answer = within(card).getByRole("button", { name: en.question.answer });
        expect(answer).toHaveProperty("disabled", true);
        // New York moves its clocks forward on 8 March 2026: a time after that has the summer offset.
        fireEvent.change(field, { target: { value: "2026-03-09T09:00" } });
        await user.click(answer);
        expect(onAnswer).toHaveBeenCalledWith({ time: "2026-03-09T09:00-04:00", zone: "America/New_York" });
      } finally {
        delete (HTMLInputElement.prototype as { showPicker?: unknown }).showPicker;
      }
    });

    it("keeps the field to type in when the webview refuses to show its picker, and answers a date or a time as written", async () => {
      process.env.TZ = "Asia/Shanghai";
      Object.defineProperty(HTMLInputElement.prototype, "showPicker", {
        configurable: true,
        value: () => {
          throw new DOMException("Not now", "NotAllowedError");
        },
      });
      try {
        const user = userEvent.setup();
        for (const [pick, value] of [
          ["date", "2027-01-09"],
          ["time", "07:30"],
        ] as const) {
          const { card, onAnswer, unmount } = ask({ id: "q", form: "time", text: "When?", pick });
          await user.click(within(card).getByRole("button", { name: en.question.pickTime }));
          const field = within(card).getByLabelText(en.question.pickTime, { selector: "input" });
          expect(field.getAttribute("type")).toBe(pick);
          expect(document.activeElement).toBe(field);
          fireEvent.change(field, { target: { value } });
          fireEvent.keyDown(field, { key: "Enter" });
          expect(onAnswer).toHaveBeenCalledWith({ time: value, zone: "Asia/Shanghai" });
          unmount();
        }
      } finally {
        delete (HTMLInputElement.prototype as { showPicker?: unknown }).showPicker;
      }
    });
  });

  describe("Several", () => {
    it("selects in each question, answers all at once, and counts a question left blank as skipped", async () => {
      const user = userEvent.setup();
      const { card, onAnswer } = ask(several);
      const answer = within(card).getByRole("button", { name: en.question.answer });
      const dinner = within(card).getByRole("group", { name: "Dinner" });
      expect(within(dinner).getByText("Have you had dinner?")).toBeTruthy();
      const yes = within(dinner).getByRole("button", { name: "Yes" });
      await user.click(yes);
      expect(yes.getAttribute("aria-pressed")).toBe("true");
      expect(onAnswer).not.toHaveBeenCalled();
      expect(answer).toHaveProperty("disabled", false);
      // A second click takes the selection back.
      await user.click(yes);
      expect(yes.getAttribute("aria-pressed")).toBe("false");
      expect(answer).toHaveProperty("disabled", true);
      await user.click(within(dinner).getByRole("button", { name: "Not yet" }));
      await user.type(within(card).getByRole("textbox", { name: "Anything on tomorrow?" }), "  A meeting at 9 ");
      await user.click(answer);
      expect(onAnswer).toHaveBeenCalledWith({ parts: [{ either: "Not yet" }, { text: "A meeting at 9" }, null] });
    });

    it("selects a time with a chip or the picker, an option, and a value", async () => {
      process.env.TZ = "Asia/Shanghai";
      const user = userEvent.setup();
      const { card, onAnswer } = ask({
        id: "q",
        form: "several",
        text: "Before I plan the trip…",
        questions: [
          { label: "Budget", question: { form: "choice", text: "How much per person?", options: [{ label: "Under ¥1,000" }, { label: "Up to ¥2,000" }] } },
          { label: "Dates", question: { form: "time", text: "Which weekend?", pick: "date", suggestions: [{ label: "Sat, Jan 9", value: "2027-01-09" }] } },
          { label: "Energy", question: { form: "scale", text: "How active?", from: 1, to: 5 } },
        ],
      });
      await user.click(within(card).getByRole("radio", { name: "Up to ¥2,000" }));
      const dates = within(card).getByRole("group", { name: "Dates" });
      const chip = within(dates).getByRole("button", { name: "Sat, Jan 9" });
      await user.click(chip);
      expect(chip.getAttribute("aria-pressed")).toBe("true");
      await user.click(within(dates).getByRole("button", { name: en.question.pickTime }));
      // Picking in the field takes the place of the chip; inside Several there is no Answer of its own.
      fireEvent.change(within(dates).getByLabelText(en.question.pickTime, { selector: "input" }), { target: { value: "2027-01-16" } });
      expect(chip.getAttribute("aria-pressed")).toBe("false");
      expect(within(dates).queryByRole("button", { name: en.question.answer })).toBeNull();
      await user.click(within(card).getByRole("button", { name: "3 of 5" }));
      expect(within(card).getByRole("button", { name: "3 of 5" }).getAttribute("aria-pressed")).toBe("true");
      await user.click(within(card).getByRole("button", { name: en.question.answer }));
      expect(onAnswer).toHaveBeenCalledWith({
        parts: [{ choices: ["Up to ¥2,000"] }, { time: "2027-01-16", zone: "Asia/Shanghai" }, { scale: 3 }],
      });
    });

    it("skips all", async () => {
      const user = userEvent.setup();
      const { card, onAnswer } = ask(several);
      await user.click(within(card).getByRole("button", { name: en.question.skipAll }));
      expect(onAnswer).toHaveBeenCalledWith({ skipped: true });
    });
  });

  describe("once answered", () => {
    const answered = (question: QuestionRequest, answer: QuestionAnswer, locale: Locale = "en") =>
      ask({ ...question, answer }, { locale, character: locale === "en" ? "Dafeiyu" : "大肥鱼" });

    it("says how, with nothing more to pick", () => {
      const cases: [QuestionRequest, QuestionAnswer, string][] = [
        [choice, { choices: ["Balloons"] }, en.question.answered("Balloons")],
        [text, { text: "Mia and Leo" }, en.question.answered("Mia and Leo")],
        [either, { words: "Sushi, but not tonight" }, en.question.answered("Sushi, but not tonight")],
        [mood, { scale: 4 }, en.question.answered("4 of 5")],
        [rating, { scale: 8 }, en.question.answered("8 of 10")],
        [reminder, { skipped: true }, en.question.skipped],
        [several, { skipped: true }, en.question.skippedAll],
        [confirm, { confirm: "go", dontAskAgain: true }, en.question.saidGoAhead + en.question.notAgain],
        [confirm, { confirm: "not-now", dontAskAgain: false }, en.question.saidNotNow],
      ];
      for (const [question, answer, said] of cases) {
        const { card, unmount } = answered(question, answer);
        expect(within(card).getByText(said)).toBeTruthy();
        const left = within(card).queryAllByRole("button").map((button) => button.textContent);
        // Confirm's Show arguments still shows what was asked.
        expect(left, said).toEqual(question.form === "confirm" ? [en.question.showArguments] : []);
        expect(within(card).queryAllByRole("textbox")).toEqual([]);
        expect(within(card).queryAllByRole("radio")).toEqual([]);
        unmount();
      }
    });

    it("shows a time in the app's language on the 24-hour clock, in the zone it was answered in", () => {
      // Where this computer is now does not move a date or a time written without a zone.
      process.env.TZ = "America/Los_Angeles";
      const cases: [QuestionAnswer, Locale, string][] = [
        [{ time: "2027-01-09", zone: "Asia/Shanghai" }, "en", "Sat, Jan 9, 2027"],
        [{ time: "20:00", zone: "Asia/Shanghai" }, "en", "20:00"],
        [{ time: "2026-12-08T21:00+08:00", zone: "Asia/Shanghai" }, "en", "Tue, Dec 8, 2026, 21:00"],
        [{ time: "2026-12-08T21:00+08:00", zone: "Asia/Shanghai" }, "zh-CN", "2026年12月8日周二 21:00"],
        [{ time: "2026-12-08T21:00+08:00", zone: "Europe/London" }, "en", "Tue, Dec 8, 2026, 13:00"],
      ];
      for (const [answer, locale, shown] of cases) {
        const { card, unmount } = answered(reminder, answer, locale);
        expect(within(card).getByText(catalogs[locale].question.answered(shown))).toBeTruthy();
        unmount();
      }
    });

    it("lists Several's answers under their labels, and Skipped for one left blank", () => {
      const { card } = answered(several, { parts: [{ either: "Yes" }, null, { time: "23:00", zone: "Asia/Shanghai" }] });
      const terms = [...card.querySelectorAll("dt")].map((term) => [term.textContent, term.nextElementSibling?.textContent]);
      expect(terms).toEqual([
        ["Dinner", "Yes"],
        ["Tomorrow", en.question.partSkipped],
        ["Bed", "23:00"],
      ]);
    });

    it("says Confirm's answer in Chinese", () => {
      const { card } = answered(confirm, { confirm: "go", dontAskAgain: true }, "zh-CN");
      expect(within(card).getByText("你同意了，并说以后这类事不用问")).toBeTruthy();
    });
  });
});
