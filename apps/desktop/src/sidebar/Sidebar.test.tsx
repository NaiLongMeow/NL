import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSource } from "../conversation/fake";
import { sessionMenu } from "../conversation/sessionMenu";
import { I18nProvider } from "../i18n/I18n";
import { en } from "../i18n/messages";
import { Sidebar } from "./Sidebar";

function renderSidebar(source = createFakeSource("en"), onSelect = vi.fn(), onScreen = vi.fn(), onSettings = vi.fn(), onNewSession = vi.fn()) {
  render(
    <I18nProvider initial="en">
      <Sidebar
        source={source}
        selected="errands"
        screen="session"
        onSelect={onSelect}
        onScreen={onScreen}
        menuFor={(id) => sessionMenu(source, en, id, { open: onSelect, settings: onSettings })}
        onNewSession={onNewSession}
        deviceName="My laptop"
      />
    </I18nProvider>,
  );
  return { onSelect, onScreen, onSettings, onNewSession };
}

const groupNames = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

describe("Sidebar", () => {
  beforeEach(() => localStorage.clear());

  it("lists shared sessions, then a group for each device, this one first", () => {
    renderSidebar();
    const shared = screen.getByRole("region", { name: en.sidebar.shared });
    expect(within(shared).getAllByRole("button").map((button) => button.textContent)).toEqual([
      expect.stringContaining(en.sidebar.shared),
      expect.stringContaining("Errands this week"),
      expect.stringContaining("Last month's bills"),
      expect.stringContaining("Evening check-in"),
      expect.stringContaining("Reminders"),
      expect.stringContaining("A gift for Mia"),
      expect.stringContaining("Dinner tonight"),
      expect.stringContaining("Today's journal"),
      expect.stringContaining("Weekend in Suzhou"),
    ]);
    expect(groupNames()).toEqual([en.sidebar.shared, `My laptop${en.sidebar.thisDevice}`, "Study desktop", "Home server", `Phone${en.sidebar.offline}`]);
  });

  it("starts a new session from the top of the sidebar", async () => {
    const user = userEvent.setup();
    const { onNewSession } = renderSidebar();
    await user.click(screen.getByRole("button", { name: en.titlebar.newSession }));
    expect(onNewSession).toHaveBeenCalledWith("shared");
  });

  it("folds a group, counting its sessions, and remembers it", async () => {
    const user = userEvent.setup();
    renderSidebar();
    await user.click(screen.getByRole("button", { name: en.sidebar.fold(en.sidebar.shared) }));
    const unfold = screen.getByRole("button", { name: en.sidebar.unfold(en.sidebar.shared) });
    expect(unfold.getAttribute("aria-expanded")).toBe("false");
    expect(unfold.textContent).toContain("8");
    expect(screen.queryByRole("button", { name: /^Errands this week/ })).toBeNull();
    cleanup();
    renderSidebar();
    expect(screen.getByRole("button", { name: en.sidebar.unfold(en.sidebar.shared) })).toBeTruthy();
    // A search looks inside folded groups.
    await user.type(screen.getByRole("searchbox", { name: en.sidebar.search }), "bills");
    expect(screen.getByRole("button", { name: /^Last month's bills/ })).toBeTruthy();
  });

  it("moves a group from its heading's menu, and remembers the order", async () => {
    const user = userEvent.setup();
    renderSidebar();
    fireEvent.contextMenu(screen.getByRole("button", { name: en.sidebar.fold("Study desktop") }));
    const menu = await screen.findByRole("menu");
    await user.click(within(menu).getByRole("menuitem", { name: en.sidebar.moveUp }));
    expect(groupNames()[1]).toBe("Study desktop");
    fireEvent.contextMenu(screen.getByRole("button", { name: en.sidebar.fold(en.sidebar.shared) }));
    expect((await screen.findByRole("menuitem", { name: en.sidebar.moveUp })).getAttribute("aria-disabled")).toBe("true");
    await user.keyboard("{Escape}");
    cleanup();
    renderSidebar();
    expect(groupNames().slice(0, 3)).toEqual([en.sidebar.shared, "Study desktop", `My laptop${en.sidebar.thisDevice}`]);
  });

  it("gives each session one status line, with the archive countdown when idle and where a task came from", () => {
    renderSidebar();
    const row = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}`) });
    expect(row("Errands this week").textContent).toContain(en.sidebar.idle("51 min"));
    expect(row("Weekend hike").textContent).toContain(en.sidebar.idle("55 min"));
    expect(row("Sorting photos").textContent).toContain(en.sidebar.question);
    expect(row("Message Mia").textContent).toContain(en.sidebar.waitingForDevice);
    expect(row("Sort the Downloads folder").textContent).toContain("Moving files…");
    expect(row("Sort the Downloads folder").textContent).toContain(en.sidebar.from("Errands this week"));
    expect(row("Errands this week").getAttribute("aria-current")).toBe("page");
  });

  it("filters the live sessions by title", async () => {
    const user = userEvent.setup();
    renderSidebar();
    await user.type(screen.getByRole("searchbox", { name: en.sidebar.search }), "photo");
    expect(screen.queryByRole("region", { name: en.sidebar.shared })).toBeNull();
    expect(screen.getByRole("button", { name: /^Sorting photos/ })).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: en.sidebar.search }), "zzz");
    expect(screen.getByText(en.sidebar.noMatch)).toBeTruthy();
  });

  it("opens a session, the archive with its count, and the other screens", async () => {
    const user = userEvent.setup();
    const { onSelect, onScreen } = renderSidebar();
    await user.click(screen.getByRole("button", { name: /^Weekend hike/ }));
    expect(onSelect).toHaveBeenCalledWith("hike");
    const archive = screen.getByRole("button", { name: new RegExp(`^${en.sidebar.archive}`) });
    expect(archive.textContent).toBe(`${en.sidebar.archive}5`);
    await user.click(archive);
    await user.click(screen.getByRole("button", { name: en.sidebar.settings }));
    expect(onScreen.mock.calls).toEqual([["archive"], ["settings"]]);
  });

  it("drops a session that was ended from the live list", () => {
    const source = createFakeSource("en");
    source.end("presentation");
    renderSidebar(source);
    expect(screen.queryByRole("button", { name: /^Presentation day/ })).toBeNull();
    expect(screen.getByRole("button", { name: new RegExp(`^${en.sidebar.archive}`) }).textContent).toBe(`${en.sidebar.archive}6`);
  });

  it("gives each session a menu of its actions (note, section 4.15)", async () => {
    const user = userEvent.setup();
    const source = createFakeSource("en");
    const { onSelect, onSettings } = renderSidebar(source);
    fireEvent.contextMenu(screen.getByRole("button", { name: /^Presentation day/ }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      en.menu.branch,
      en.menu.carryOn,
      en.menu.summarize,
      en.menu.settings,
      en.menu.archive,
    ]);
    await user.click(within(menu).getByRole("menuitem", { name: en.menu.branch }));
    const branch = onSelect.mock.calls.at(-1)?.[0] as string;
    expect(source.conversation(branch)?.origin).toMatchObject({ kind: "branch", session: { id: "presentation" } });
    expect(screen.getByRole("button", { name: /^Presentation day \(branch\)/ })).toBeTruthy();

    fireEvent.contextMenu(screen.getByRole("button", { name: /^Presentation day(?! \()/ }));
    await user.click(await screen.findByRole("menuitem", { name: en.menu.settings }));
    expect(onSettings).toHaveBeenCalledWith("presentation");
  });

  it("does not summarize a session while its turn runs, and archives one from its menu", async () => {
    const user = userEvent.setup();
    const source = createFakeSource("en");
    renderSidebar(source);
    fireEvent.contextMenu(screen.getByRole("button", { name: /^Sort the Downloads folder/ }));
    const summarize = await screen.findByRole("menuitem", { name: en.menu.summarize });
    expect(summarize.getAttribute("aria-disabled")).toBe("true");
    await user.keyboard("{Escape}");

    fireEvent.contextMenu(screen.getByRole("button", { name: /^Presentation day/ }));
    await user.click(await screen.findByRole("menuitem", { name: en.menu.archive }));
    expect(screen.queryByRole("button", { name: /^Presentation day/ })).toBeNull();
    expect(source.archive()[0]).toMatchObject({ id: "presentation", reason: "ended" });
  });
});
