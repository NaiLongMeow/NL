import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuestionRequest } from "../conversation/model";
import { I18nProvider } from "../i18n/I18n";
import { en } from "../i18n/messages";
import * as channel from "./channel";
import { CLICK_MS, PLAY_MS, PetWindow } from "./PetWindow";

describe("PetWindow", () => {
  it("shows the ball outside the desktop app, where there are no avatars", async () => {
    const { container } = render(
      <I18nProvider initial="en">
        <PetWindow />
      </I18nProvider>,
    );
    const pet = await screen.findByTitle(en.pet.hint);
    expect(pet.dataset.look).toBe("ball");
    expect(container.querySelector("[data-cue='idle'] svg")).toBeTruthy();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows the input over a message and the message over the activity line", async () => {
    const status = vi.spyOn(channel, "followStatus");
    const messages = vi.spyOn(channel, "subscribePet");
    render(
      <I18nProvider initial="en">
        <PetWindow />
      </I18nProvider>,
    );
    await screen.findByTitle(en.pet.hint);
    const [setStatus, openInput] = status.mock.calls[0]!;
    const [setCue, , say] = messages.mock.calls[0]!;
    act(() => setStatus({ activity: "Searching the web…", question: null }));
    expect(screen.getByRole("status").textContent).toBe("Searching the web…");
    act(() => say({ id: "m1", text: "Found the forecast." }));
    expect(screen.getByRole("status").textContent).toBe("Found the forecast.");
    act(() => openInput());
    const input = screen.getByRole("textbox", { name: en.pet.input });
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.click(screen.getByText("Found the forecast."));
    expect(screen.getByRole("status").textContent).toBe("Searching the web…");
    act(() => {
      setCue("question");
      setStatus({ activity: null, question: null });
    });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  /** Renders the pet, and returns what the main window would tell it and what it tells the main window. */
  async function followedPet() {
    const status = vi.spyOn(channel, "followStatus");
    const messages = vi.spyOn(channel, "subscribePet");
    const spies = {
      answer: vi.spyOn(channel, "answerFromPet"),
      send: vi.spyOn(channel, "sendPetText"),
      details: vi.spyOn(channel, "openInMain"),
    };
    render(
      <I18nProvider initial="en">
        <PetWindow />
      </I18nProvider>,
    );
    await screen.findByTitle(en.pet.hint);
    const [setStatus, openInput] = status.mock.calls[0]!;
    const [, , say] = messages.mock.calls[0]!;
    const asks = (session: string, question: QuestionRequest) => act(() => setStatus({ activity: "Waiting for your answer…", question: { session, name: "Dafeiyu", question } }));
    return { ...spies, asks, setStatus, openInput, say };
  }
  const card = () => screen.getByRole("region", { name: en.question.title("Dafeiyu") });
  const dinner: QuestionRequest = { id: "dn1", form: "either", text: "Hotpot or sushi?", choices: ["Hotpot", "Sushi"] };

  it("shows the question the followed session waits on over a message and the activity line, and answers it there", async () => {
    const user = userEvent.setup();
    const pet = await followedPet();
    pet.asks("dinner", dinner);
    act(() => pet.say({ id: "m1", text: "Found the forecast." }));
    expect(within(card()).getByText("Hotpot or sushi?")).toBeTruthy();
    expect(screen.queryByText("Found the forecast.")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    await user.click(within(card()).getByRole("button", { name: "Sushi" }));
    expect(pet.answer).toHaveBeenCalledWith("dinner", "dn1", { either: "Sushi" });
    await user.click(within(card()).getByRole("button", { name: en.pet.details }));
    expect(pet.details).toHaveBeenCalledWith("dinner");
    // Once the question no longer waits, the message shows again.
    act(() => pet.setStatus({ activity: null, question: null }));
    expect(screen.getByText("Found the forecast.")).toBeTruthy();
  });

  it("keeps clicks on the question card from the pet, which would open its input", async () => {
    const pet = await followedPet();
    pet.asks("dinner", dinner);
    vi.useFakeTimers();
    fireEvent.click(within(card()).getByRole("button", { name: "Hotpot" }), { detail: 1 });
    act(() => vi.advanceTimersByTime(CLICK_MS));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("answers in the user's own words from the input while a question waits, and a Text question with what was typed", async () => {
    const user = userEvent.setup();
    const pet = await followedPet();
    pet.asks("dinner", dinner);
    act(() => pet.openInput());
    expect(screen.queryByRole("region", { name: en.question.title("Dafeiyu") })).toBeNull();
    await user.type(screen.getByRole("textbox", { name: en.composer.answerPlaceholder("Dafeiyu") }), "Noodles instead{Enter}");
    expect(pet.answer).toHaveBeenLastCalledWith("dinner", "dn1", { words: "Noodles instead" });

    pet.asks("journal", { id: "j2", form: "text", text: "What was the best part of today?", long: true });
    await user.click(within(card()).getByRole("button", { name: en.question.answer }));
    await user.type(screen.getByRole("textbox", { name: en.composer.answerPlaceholder("Dafeiyu") }), "The walk by the lake{Enter}");
    expect(pet.answer).toHaveBeenLastCalledWith("journal", "j2", { text: "The walk by the lake" });
    expect(pet.send).not.toHaveBeenCalled();

    // With nothing waiting, the input talks to the character again.
    act(() => pet.setStatus({ activity: null, question: null }));
    act(() => pet.openInput());
    await user.type(screen.getByRole("textbox", { name: en.pet.input }), "Good night{Enter}");
    expect(pet.send).toHaveBeenCalledWith("Good night");
    expect(pet.answer).toHaveBeenCalledTimes(2);
  });

  it("plays when double-clicked, once at a time, and then stops: a double click never closes anything", async () => {
    const { container } = render(
      <I18nProvider initial="en">
        <PetWindow />
      </I18nProvider>,
    );
    const pet = await screen.findByTitle(en.pet.hint);
    vi.useFakeTimers();
    const ball = () => container.querySelector("[data-cue]")!;
    expect(ball().hasAttribute("data-play")).toBe(false);
    fireEvent.doubleClick(pet);
    expect(ball().getAttribute("data-play")).toBe("joy");
    act(() => vi.advanceTimersByTime(PLAY_MS / 2));
    fireEvent.doubleClick(pet);
    act(() => vi.advanceTimersByTime(PLAY_MS / 2));
    expect(ball().hasAttribute("data-play")).toBe(false);
    expect(pet.isConnected).toBe(true);
  });

  it("keeps the webview's own menu away from a right click, which opens the pet's menu in the app", async () => {
    render(
      <I18nProvider initial="en">
        <PetWindow />
      </I18nProvider>,
    );
    const pet = await screen.findByTitle(en.pet.hint);
    expect(fireEvent.contextMenu(pet)).toBe(false);
  });
});
