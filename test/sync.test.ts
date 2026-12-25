import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { limitStorage, startMac } from "./mac";

// Two devices are two copies of localStorage; opening one loads the app's code fresh, as a page load does.

let mac: Awaited<ReturnType<typeof startMac>>;
beforeEach(async () => {
  mac = await startMac();
  localStorage.clear();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => mac.stop());

async function open(device?: Record<string, string>) {
  if (device) {
    localStorage.clear();
    for (const [key, value] of Object.entries(device)) localStorage.setItem(key, value);
  }
  vi.resetModules();
  const [{ startSync }, { useWordStore }, { useListStore }, { useSyncStore }] = await Promise.all([
    import("@/lib/sync"),
    import("@/stores/wordStore"),
    import("@/stores/listStore"),
    import("@/stores/syncStore"),
  ]);
  startSync();
  const words = () => useWordStore.getState();
  return { words, lists: () => useListStore.getState(), problem: () => useSyncStore.getState().problem };
}
const device = () => ({ ...localStorage }) as Record<string, string>;
const synced = () => vi.waitFor(() => expect(localStorage.getItem("lexicon-sync")).not.toBeNull());
const onMac = async (key: string) => (await mac.docs()).has(key);

it("a word saved on one device shows on another, and so does removing it", async () => {
  const a = await open();
  a.words().saveWord("Ember");
  a.lists().addWordToList("favorites", "Ember");
  await vi.waitFor(async () => expect(await onMac("member/favorites/ember")).toBe(true));
  const deviceA = device();

  const b = await open({});
  await vi.waitFor(() => expect(b.words().order).toEqual(["ember"]));
  expect(
    b
      .lists()
      .getListsForWord("ember")
      .map((l) => l.id),
  ).toEqual(["favorites"]);
  b.words().removeWord("ember");
  await vi.waitFor(async () => expect(await onMac("word/ember")).toBe(false));

  const again = await open(deviceA);
  expect(again.words().order).toEqual(["ember"]);
  await vi.waitFor(() => expect(again.words().order).toEqual([]));
});

it("says so while a change can't reach the Mac, and sends it once it can", async () => {
  const a = await open();
  await synced();
  expect(a.problem()).toBeNull();
  mac.trouble = "down";
  a.words().saveWord("ember");
  await vi.waitFor(() => expect(a.problem()).toBe("waiting"));
  expect(await onMac("word/ember")).toBe(false);

  mac.trouble = null;
  window.dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(a.problem()).toBeNull());
  expect(await onMac("word/ember")).toBe(true);
});

it("stays quiet when the Mac is away but nothing is waiting", async () => {
  const a = await open();
  await synced();
  const before = vi.mocked(console.warn).mock.calls.length;
  mac.trouble = 500;
  window.dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(vi.mocked(console.warn).mock.calls.length).toBeGreaterThan(before));
  expect(a.problem()).toBeNull();
});

it("makes room for a word by dropping looked-up definitions", async () => {
  const a = await open();
  await synced();
  localStorage.setItem("lexicon-def:old", "x".repeat(5000));
  limitStorage(() => localStorage.getItem("lexicon-def:old") !== null);
  a.words().saveWord("ember");
  expect(localStorage.getItem("lexicon-words")).toContain("ember");
  expect(localStorage.getItem("lexicon-def:old")).toBeNull();
});

it.each([
  ["anything", () => true],
  // The words are refused but the smaller sync state fits: the pair that could read as a deletion
  ["the words", (key: string) => key === "lexicon-words"],
])("a browser with no room for %s doesn't lose a word, here or on the Mac", async (_, refuse) => {
  const a = await open();
  a.words().saveWord("ember");
  await vi.waitFor(async () => expect(await onMac("word/ember")).toBe(true));
  await vi.waitFor(() => expect(localStorage.getItem("lexicon-sync")).toContain("word/ember"));

  const full = limitStorage(refuse);
  a.words().saveWord("lucent");
  await vi.waitFor(async () => expect(await onMac("word/lucent")).toBe(true));
  await vi.waitFor(() => expect(a.problem()).toBeNull());
  expect(a.words().order).toEqual(["lucent", "ember"]);
  mac.trouble = "down";
  a.words().saveWord("halcyon");
  await vi.waitFor(() => expect(a.problem()).toBe("only-in-this-tab"));
  expect(a.words().order).toContain("halcyon");

  // Next visit: the browser only has its older copy, which must not read as "lucent was deleted"
  full.mockRestore();
  mac.trouble = null;
  const later = await open(device());
  await vi.waitFor(() => expect(later.words().order).toContain("lucent"));
  later.words().saveWord("reverie");
  await vi.waitFor(async () => expect(await onMac("word/reverie")).toBe(true));
  expect(await onMac("word/lucent")).toBe(true);
});

it("the words missing from a browser come back from the Mac instead of being deleted there", async () => {
  await mac.put(["word/ember", '{"id":"e","savedAt":1,"mastery":"new"}']);
  const a = await open();
  await vi.waitFor(() => expect(a.words().order).toEqual(["ember"]));
  await synced();
  const state = device();
  delete state["lexicon-words"];
  const b = await open(state);
  await vi.waitFor(() => expect(b.words().order).toEqual(["ember"]));
  expect(await onMac("word/ember")).toBe(true);
});

it("three right answers in a row make a word mastered, and a miss brings it back down", async () => {
  const a = await open();
  a.words().saveWord("ember");
  const answers = [true, true, true, false, false];
  const mastery = answers.map((correct, i) => {
    a.words().addQuizAttempt("Ember", { timestamp: i, correct, questionType: "synonym-pick" });
    return a.words().words.ember?.mastery;
  });
  expect(mastery).toEqual(["learning", "familiar", "mastered", "familiar", "familiar"]);
});

it("importing adds what's new, keeps what's here and joins lists by name", async () => {
  const a = await open();
  a.words().saveWord("ember");
  a.lists().addWordToList("favorites", "ember");
  const result = a.words().importData(
    JSON.stringify({
      words: [{ word: "Ember", mastery: "mastered" }, { word: "lucent" }, null],
      lists: [
        { id: "other", name: "Favorites", words: ["lucent", "ember"] },
        { id: "new", name: "New", words: [] },
      ],
    }),
  );
  expect(result).toEqual({ added: 1, skipped: 1, unreadable: 1 });
  expect(a.words().words.ember?.mastery).toBe("new");
  expect(a.lists().lists.map((l) => [l.name, l.words])).toEqual([
    ["Liked Words", []],
    ["Favorites", ["ember", "lucent"]],
    ["Interesting Words", []],
    ["New", []],
  ]);
  // What was exported comes back whole
  const file = a.words().exportData();
  a.words().removeWord("ember");
  a.words().importData(file);
  expect(a.words().isSaved("ember")).toBe(true);
});
