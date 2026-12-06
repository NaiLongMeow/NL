import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuestionAnswer, QuestionRequest } from "../conversation/model";
import { I18nProvider } from "../i18n/I18n";
import { catalogs, en, type Locale } from "../i18n/messages";
import { PetActivity, PetInput, PetQuestion } from "./PetPanels";
import { CLICK_MS, PetWindow } from "./PetWindow";

const inEnglish = (node: React.ReactNode) => render(<I18nProvider initial="en">{node}</I18nProvider>);

describe("beside the pet", () => {
  afterEach(() => vi.useRealTimers());

  it("a single click opens the input, but a double click only plays", async () => {
    inEnglish(<PetWindow />);
    const pet = await screen.findByTitle(en.pet.hint);
    vi.useFakeTimers();
    fireEvent.click(pet, { detail: 1 });
    fireEvent.click(pet, { detail: 2 });
    fireEvent.doubleClick(pet);
    act(() => vi.advanceTimersByTime(CLICK_MS));
    expect(screen.queryByRole("textbox", { name: en.pet.input })).toBeNull();
    fireEvent.click(pet, { detail: 1 });
    act(() => vi.advanceTimersByTime(CLICK_MS));
    expect(screen.getByRole("textbox", { name: en.pet.input })).toBeTruthy();
  });

  it("the input sends what was typed on Enter and closes on Esc", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const onClose = vi.fn();
    inEnglish(<PetInput onSend={onSend} onClose={onClose} />);
    await user.type(screen.getByRole("textbox", { name: en.pet.input }), "  feed the cat {Enter}");
    expect(onSend).toHaveBeenCalledWith("feed the cat");
    expect(onClose).toHaveBeenCalled();
  });

  it("the activity line says what the character is doing", () => {
    inEnglish(<PetActivity text="Searching the web…" />);
    expect(screen.getByRole("status").textContent).toBe("Searching the web…");
  });
});

describe("a question beside the pet", () => {
  /** Shows `question` as the pet's small card, and returns it with the spies its buttons call. */
  function petAsks(question: QuestionRequest, { locale = "en", name = "Dafeiyu" }: { locale?: Locale; name?: string } = {}) {
    const onAnswer = vi.fn<(answer: QuestionAnswer) => void>();
    const onInput = vi.fn();
    const onDetails = vi.fn();
    const { unmount } = render(
      <I18nProvider initial={locale}>
        <PetQuestion name={name} question={question} onAnswer={onAnswer} onInput={onInput} onDetails={onDetails} />
      </I18nProvider>,
    );
    const card = screen.getByRole("region", { name: catalogs[locale].question.title(name) });
    const buttons = () => within(card).getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent);
    return { card, buttons, onAnswer, onInput, onDetails, unmount };
  }

  it("answers Either with its two buttons, and Details opens the session", async () => {
    const user = userEvent.setup();
    const { card, buttons, onAnswer, onDetails } = petAsks({ id: "q", form: "either", text: "Hotpot or sushi?", choices: ["Hotpot", "Sushi"] });
    expect(within(card).getByText("Hotpot or sushi?")).toBeTruthy();
    expect(buttons()).toEqual(["Hotpot", "Sushi", en.pet.details]);
    await user.click(within(card).getByRole("button", { name: "Sushi" }));
    expect(onAnswer).toHaveBeenCalledWith({ either: "Sushi" });
    await user.click(within(card).getByRole("button", { name: en.pet.details }));
    expect(onDetails).toHaveBeenCalledTimes(1);
  });

  it("answers Confirm with Go ahead or Not now, without the box Don't ask me about this again", async () => {
    const user = userEvent.setup();
    const confirm: QuestionRequest = { id: "q", form: "confirm", action: "delete 12 old installers", device: "My laptop" };
    const { card, buttons, onAnswer } = petAsks(confirm);
    expect(within(card).getByText(en.question.wants("Dafeiyu", "delete 12 old installers", "My laptop"))).toBeTruthy();
    expect(buttons()).toEqual([en.question.goAhead, en.question.notNow, en.pet.details]);
    expect(within(card).queryByRole("checkbox")).toBeNull();
    await user.click(within(card).getByRole("button", { name: en.question.goAhead }));
    await user.click(within(card).getByRole("button", { name: en.question.notNow }));
    expect(onAnswer.mock.calls).toEqual([[{ confirm: "go", dontAskAgain: false }], [{ confirm: "not-now", dontAskAgain: false }]]);
  });

  it("shows a Choice of one among up to three as buttons, and a Scale of five as its row", async () => {
    const user = userEvent.setup();
    const choice = petAsks({ id: "q", form: "choice", text: "Which card?", options: [{ label: "Balloons" }, { label: "A cat" }, { label: "A night sky" }] });
    expect(choice.buttons()).toEqual(["Balloons", "A cat", "A night sky", en.pet.details]);
    await user.click(within(choice.card).getByRole("button", { name: "A cat" }));
    expect(choice.onAnswer).toHaveBeenCalledWith({ choices: ["A cat"] });
    choice.unmount();

    const scale = petAsks({ id: "q", form: "scale", text: "How are you feeling?", from: 1, to: 5, faces: true });
    const row = within(scale.card).getByRole("group", { name: "How are you feeling?" });
    const faces = within(row).getAllByRole("button");
    expect(faces.map((face) => face.getAttribute("aria-label"))).toEqual(["1 of 5", "2 of 5", "3 of 5", "4 of 5", "5 of 5"]);
    expect(faces.every((face) => face.querySelector("svg"))).toBe(true);
    await user.click(within(row).getByRole("button", { name: "2 of 5" }));
    expect(scale.onAnswer).toHaveBeenCalledWith({ scale: 2 });
    expect(within(scale.card).getByRole("button", { name: en.pet.details })).toBeTruthy();
  });

  it("opens the pet's input for Text, which then answers it", async () => {
    const user = userEvent.setup();
    const { card, buttons, onInput, onDetails } = petAsks({ id: "q", form: "text", text: "Who's coming along?" });
    expect(buttons()).toEqual([en.question.answer, en.pet.details]);
    await user.click(within(card).getByRole("button", { name: en.question.answer }));
    expect(onInput).toHaveBeenCalledTimes(1);
    expect(onDetails).not.toHaveBeenCalled();
  });

  it("shows every other form with Answer, which opens the session in the main window", async () => {
    const user = userEvent.setup();
    const others: QuestionRequest[] = [
      { id: "q", form: "choice", text: "Which snacks?", multiple: true, options: [{ label: "Crisps" }, { label: "Fruit" }] },
      { id: "q", form: "choice", text: "Which one?", options: [{ label: "A" }, { label: "B" }, { label: "C" }, { label: "D" }] },
      { id: "q", form: "scale", text: "How was today?", from: 0, to: 10 },
      { id: "q", form: "time", text: "When should I remind you?", pick: "datetime", suggestions: [{ label: "Tonight", value: "2026-12-08T21:00+08:00" }] },
      { id: "q", form: "several", text: "Before I plan the trip…", questions: [{ label: "Who", question: { form: "text", text: "Who's coming?" } }] },
    ];
    for (const question of others) {
      const { card, buttons, onAnswer, onDetails, unmount } = petAsks(question);
      expect(buttons(), question.form).toEqual([en.question.answer]);
      await user.click(within(card).getByRole("button", { name: en.question.answer }));
      expect(onDetails).toHaveBeenCalledTimes(1);
      expect(onAnswer).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("reads in Chinese", () => {
    const confirm: QuestionRequest = { id: "q", form: "confirm", action: "删除 12 个旧安装包", device: "我的笔记本" };
    const { card, buttons } = petAsks(confirm, { locale: "zh-CN", name: "大肥鱼" });
    expect(within(card).getByText("大肥鱼想在我的笔记本上删除 12 个旧安装包")).toBeTruthy();
    expect(buttons()).toEqual(["可以", "先别", "详情"]);
  });
});
