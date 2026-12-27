import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { limitStorage, startMac } from "./mac";

let mac: Awaited<ReturnType<typeof startMac>>;
let user: ReturnType<typeof userEvent.setup>;

beforeEach(async () => {
  mac = await startMac();
  localStorage.clear();
  user = userEvent.setup();
  vi.stubGlobal("scrollTo", () => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(async () => {
  cleanup();
  await mac.stop();
});

/** Opens Lexicon as a fresh page load does, with these words saved. */
async function open(path = "/", saved: string[] = []) {
  vi.resetModules();
  history.replaceState(null, "", path);
  const [{ default: App }, { useWordStore }, { startSync }] = await Promise.all([
    import("@/App"),
    import("@/stores/wordStore"),
    import("@/lib/sync"),
  ]);
  for (const word of saved) useWordStore.getState().saveWord(word);
  startSync();
  render(<App />);
}
const button = (name: string | RegExp) => screen.findByRole("button", { name });
const stored = (key: string) => localStorage.getItem(key) ?? "";
const pickFile = (text: string) =>
  user.upload(
    document.querySelector<HTMLInputElement>("input[type=file]")!,
    // jsdom's own files have no text()
    Object.assign(new File([text], "a.json", { type: "application/json" }), { text: async () => text }),
  );

it("looks a word up, saves it and puts it in a list", async () => {
  await open("/saved");
  await user.keyboard("{Meta>}k{/Meta}");
  const dialog = await screen.findByRole("dialog", { name: "Look up a word" });
  await user.type(within(dialog).getByRole("textbox", { name: "Word" }), " Ember {Enter}");
  await within(dialog).findByText("What ember means");
  await user.click(within(dialog).getByRole("button", { name: "Save word" }));
  await user.click(within(dialog).getByRole("button", { name: "Add to list" }));
  await user.click(within(dialog).getByRole("button", { name: "Favorites" }));
  expect(within(dialog).getByText("In 1 list")).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("button", { name: /Favorites\s*1 word/ })).toBeTruthy();
  expect(await button(/ember\s*What ember means/)).toBeTruthy();
});

it("shuffles Explore without changing the daily word and opens a suggestion", async () => {
  await open();
  const daily = await screen.findByRole("article");
  const explore = within(screen.getByRole("region", { name: "Explore" }));
  const shuffle = explore.getByRole("button", { name: "Shuffle" });
  const words = () => explore.getAllByRole("button").filter((b) => b !== shuffle);
  const first = words().map((b) => b.textContent);
  expect(first).toHaveLength(6);
  await user.click(shuffle);
  const next = words();
  expect(new Set([...first, ...next.map((b) => b.textContent)]).size).toBe(12);
  expect(screen.getByRole("article")).toBe(daily);
  await user.click(next[0]!);
  const dialog = await screen.findByRole("dialog");
  await within(dialog).findByText(`What ${next[0]!.textContent} means`);
});

it("dismisses the list picker before search and returns focus to the trigger", async () => {
  await open("/saved");
  const trigger = await button("Look up a word");
  await user.click(trigger);
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Word" }));
  await user.keyboard("ember{Enter}");
  const list = await button("Add to list");
  await user.click(list);
  await user.tab();
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(list);
  expect(screen.getByRole("dialog")).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it("says why a look-up didn't work", async () => {
  await open("/search?q=zzz");
  expect((await screen.findByRole("alert")).textContent).toBe('No definitions found for "zzz".');
  expect(location.pathname).toBe("/");
  mac.dictionary = "down";
  const box = screen.getByRole("textbox", { name: "Word" });
  await user.clear(box);
  await user.type(box, "ember{Enter}");
  await waitFor(
    () =>
      expect(screen.getAllByRole("alert").map((a) => a.textContent)).toContain(
        "Can't reach the dictionary. Check your connection and try again.",
      ),
    { timeout: 3000 },
  );
});

it("a saved word that won't load says so instead of opening empty", async () => {
  await open("/saved", ["zzz"]);
  await user.click(await button("zzz"));
  const dialog = await screen.findByRole("dialog", { name: "zzz" });
  expect((await within(dialog).findByRole("alert")).textContent).toBe('No definitions found for "zzz".');
});

it("looks each word up once, and not again on the next visit", async () => {
  await open("/saved", ["ember"]);
  await button(/What ember means/);
  cleanup();
  await open("/saved");
  await button(/What ember means/);
  expect(mac.lookups).toEqual(["ember"]);
});

it("makes, renames and deletes a list, asking before it deletes", async () => {
  await open("/saved");
  await user.click(await button("New list"));
  await user.type(screen.getByRole("textbox", { name: "List name" }), " Weather {Enter}");
  await user.click(await button(/Weather\s*0 words/));
  await user.click(await button("Rename list"));
  await user.clear(screen.getByRole("textbox", { name: "List name" }));
  await user.keyboard("Sky{Enter}");
  expect(screen.getByRole("heading", { name: /Sky/ })).toBeTruthy();

  const ask = vi.fn(() => false);
  vi.stubGlobal("confirm", ask);
  await user.click(await button("Delete"));
  expect(stored("lexicon-lists")).toContain("Sky");
  ask.mockReturnValue(true);
  await user.click(await button("Delete"));
  expect(stored("lexicon-lists")).not.toContain("Sky");
  expect(await button(/Favorites/)).toBeTruthy();
});

it("renaming starts from the list's current name, even if another device changed it", async () => {
  await open("/saved");
  await user.click(await button(/Favorites/));
  const { useListStore } = await import("@/stores/listStore");
  useListStore.getState().renameList("favorites", "Best");
  await screen.findByRole("heading", { name: /Best/ });
  await user.click(await button("Rename list"));
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "List name" }).value).toBe("Best");
});

it("importing says what happened", async () => {
  await open("/saved", ["ember"]);
  await screen.findByRole("heading", { name: "Saved" });
  await pickFile("{}");
  await screen.findByText("That file isn't a Lexicon export, so nothing was imported.");
  await pickFile(JSON.stringify({ words: [{ word: "ember" }, { word: "lucent" }, 5] }));
  await screen.findByText("Imported 1 word · 1 already saved · 1 couldn't be read");
  expect(await button(/lucent/)).toBeTruthy();
});

it("a quiz scores answers and records them on the words", async () => {
  await open("/practice", ["ember", "lucent", "petrichor", "halcyon"]);
  await user.click(await button("Start Quiz"));
  const total = 4;
  for (let i = 0; i < total; i++) {
    const count = await screen.findByText(`${i + 1} / ${total}`);
    const card = count.parentElement!.parentElement!;
    const prompt = card.querySelector("p")!.textContent;
    const word = ["ember", "lucent", "petrichor", "halcyon"].find(
      (w) =>
        stored("lexicon-words").includes(w) &&
        (prompt.includes(`"${w}"`) || within(card).queryByRole("button", { name: w })),
    );
    expect(word).toBeTruthy();
    await user.click(within(card).getAllByRole("button")[0]!);
    await user.click(await button(i === total - 1 ? "See Results" : "Next"));
  }
  await screen.findByText("Your mastery levels have been updated based on your answers.");
  const { state } = JSON.parse(stored("lexicon-words")) as {
    state: { words: Record<string, { mastery: string; quizHistory: { correct: boolean }[] }> };
  };
  const saved = Object.values(state.words);
  expect(saved.every((w) => w.quizHistory.length === 1 && w.mastery === "learning")).toBe(true);
  const right = saved.filter((w) => w.quizHistory[0]?.correct).length;
  expect(screen.getByText(`/ ${total}`).parentElement?.textContent).toBe(`${right}/ ${total}`);
});

it("practice needs four words, and says when definitions didn't load", async () => {
  await open("/practice", ["ember"]);
  await screen.findByText("Save at least 4 words");
  cleanup();
  localStorage.clear();
  await open("/practice", ["zza", "zzb", "zzc", "zzd"]);
  await screen.findByText(/Couldn't build a quiz/);
});

it("says when a change is waiting for the Mac, and when it could be lost", async () => {
  mac.trouble = "down";
  await open("/", ["ember"]);
  await screen.findByText("Couldn't sync with the Mac. Your changes are kept on this device.");
  cleanup();
  limitStorage(() => true);
  await open("/", ["lucent"]);
  await screen.findByText(/no room left\. Close this page and your latest changes are lost/);
});

it("says when the pronunciation won't play", async () => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new Error("no sound"));
  await open("/search?q=ember");
  const dialog = await screen.findByRole("dialog");
  await user.click(await within(dialog).findByRole("button", { name: "Pronounce word" }));
  await within(dialog).findByText("Couldn't play");
});

it("an address that doesn't exist opens Discover", async () => {
  await open("/nothing-here");
  await screen.findByText("Word of the Day");
  expect(location.pathname).toBe("/");
});

it("a page that breaks shows a message instead of going blank", async () => {
  const { default: ErrorScreen } = await import("@/components/ErrorScreen");
  const quiet = new AbortController();
  window.addEventListener("error", (e) => e.preventDefault(), { signal: quiet.signal });
  const Broken = () => {
    throw new Error("broken");
  };
  render(
    <ErrorScreen>
      <Broken />
    </ErrorScreen>,
  );
  expect(screen.getByRole("alert").textContent).toContain("This page didn't open");
  quiet.abort();
});
