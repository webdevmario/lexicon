import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readExport } from "@/lib/exportFile";
import { generateQuiz } from "@/lib/quiz";
import { diff, apply, fromDocs, mergeFirst, toDocs } from "@/lib/syncDocs";
import { getDiscoveryWords, getWordOfTheDay } from "@/lib/wotd";
import type { SavedWord, WordEntry } from "@/types";
import type { WordList } from "@/stores/listStore";
import { entryFor } from "./mac";

const word = (name: string, more: Partial<SavedWord> = {}): SavedWord => ({
  id: `${name}-1`,
  word: name,
  savedAt: 100,
  mastery: "new",
  quizHistory: [],
  ...more,
});
const list = (id: string, words: string[], more: Partial<WordList> = {}): WordList => ({
  id,
  name: id,
  words,
  createdAt: 1,
  ...more,
});
const docs = (words: SavedWord[], lists: WordList[] = []) =>
  toDocs({ words: Object.fromEntries(words.map((w) => [w.word, w])), lists });

describe("sync documents", () => {
  it("turns a collection into documents and back", () => {
    const attempt = (timestamp: number) =>
      ({ timestamp, correct: true, questionType: "synonym-pick" }) as const;
    const words = [
      word("café au lait", { note: "a/b", savedAt: 5, quizHistory: [attempt(1), attempt(2)] }),
      word("newer", { savedAt: 9, mastery: "familiar" }),
    ];
    const lists = [list("a", ["newer", "café au lait"]), list("b", [], { createdAt: 2 })];
    const back = fromDocs(docs(words, lists));
    expect(Object.values(back.words)).toEqual(words);
    expect(back.order).toEqual(["newer", "café au lait"]);
    expect(back.lists).toEqual(lists);
  });

  it("the difference, applied to the older one, gives the newer one", () => {
    const before = docs([word("kept"), word("gone")]);
    const after = docs([word("kept", { mastery: "mastered" }), word("added")]);
    const changes = diff(before, after);
    expect(changes).toHaveLength(3);
    expect(changes).toContainEqual(["word/gone", null]);
    expect(apply(before, changes)).toEqual(after);
    expect(diff(after, after)).toEqual([]);
  });

  it("a first sync keeps both sides, with the higher mastery and the earlier date", () => {
    const mine = docs(
      [word("both", { savedAt: 1, mastery: "familiar", note: "mine" }), word("mine")],
      [list("local-id", ["mine"], { name: "Shared" })],
    );
    const theirs = docs(
      [word("both", { savedAt: 7, mastery: "learning" }), word("theirs")],
      [list("their-id", ["theirs"], { name: "Shared" })],
    );
    const { words, lists } = fromDocs(mergeFirst(mine, theirs));
    expect(Object.keys(words).toSorted()).toEqual(["both", "mine", "theirs"]);
    expect(words.both).toMatchObject({ savedAt: 1, mastery: "familiar", note: "mine" });
    expect(lists).toHaveLength(1);
    expect(lists[0]?.id).toBe("their-id");
    expect(lists[0]?.words.toSorted()).toEqual(["mine", "theirs"]);
  });

  it("drops a list entry or a quiz answer whose list or word is gone", () => {
    const back = fromDocs(
      new Map([
        ["member/gone/ember", "{}"],
        ["quiz/gone/5", '{"correct":true}'],
      ]),
    );
    expect(back).toEqual({ words: {}, order: [], lists: [] });
  });
});

describe("reading an export", () => {
  const read = (x: unknown) => readExport(JSON.stringify(x));

  it("reads both formats", () => {
    expect(read([word("ember")]).words).toEqual([word("ember")]);
    const file = read({ version: 2, words: [word("ember")], lists: [list("a", ["Ember"])] });
    expect(file).toEqual({ words: [word("ember")], lists: [list("a", ["ember"])], unreadable: 0 });
  });

  it.each(["not json", "null", "{}", '{"words":"ember"}', '{"words":[],"lists":5}'])("refuses %s", (text) => {
    expect(() => readExport(text)).toThrow();
  });

  it("repairs what it can and counts the rest", () => {
    const file = read([
      { word: " Ember ", mastery: "expert", quizHistory: "none", savedAt: "today", note: 5 },
      { word: "lucent", quizHistory: [null, { timestamp: 1, correct: true, questionType: "synonym-pick" }] },
      { word: "x".repeat(500) },
      { word: "half \ud83d" },
      { word: 5 },
      null,
    ]);
    expect(file.unreadable).toBe(4);
    expect(file.words[0]).toMatchObject({ word: "ember", mastery: "new", quizHistory: [] });
    expect(file.words[0]?.savedAt).toBeTypeOf("number");
    expect(file.words[0]?.note).toBeUndefined();
    expect(file.words[1]?.quizHistory).toHaveLength(1);
  });

  it("leaves out lists it can't read, and words in them that aren't words", () => {
    const { lists } = read({
      words: [],
      lists: [null, { name: "No words" }, { name: "A", words: ["ok", 5, ""] }],
    });
    expect(lists).toMatchObject([{ name: "A", words: ["ok"], createdAt: expect.any(Number) as number }]);
    expect(lists[0]?.id).toMatch(/^list-/);
  });
});

describe("the quiz", () => {
  const names = ["ember", "lucent", "petrichor", "halcyon", "gossamer", "reverie"];
  const entries = (words: string[]) => new Map<string, WordEntry>(words.map((w) => [w, entryFor(w)]));

  it("asks about different words, each with four different choices and one right answer", () => {
    for (let i = 0; i < 100; i++) {
      const quiz = generateQuiz(
        names.map((n) => word(n)),
        entries(names),
      );
      expect(quiz).toHaveLength(5);
      expect(new Set(quiz.map((q) => q.word)).size).toBe(5);
      for (const q of quiz) {
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(q.correctAnswer);
        if (q.type === "definition-match") expect(q.prompt).not.toContain(q.word);
        if (q.type === "reverse-lookup") expect(q.correctAnswer).toBe(`What ${q.word} means`);
        if (q.type === "synonym-pick") expect(q.correctAnswer).toBe(`${q.word.slice(0, 3)}ish`);
      }
    }
  });

  it("needs four words, and skips the ones that didn't load", () => {
    expect(
      generateQuiz(
        names.slice(0, 3).map((n) => word(n)),
        entries(names),
      ),
    ).toEqual([]);
    const quiz = generateQuiz(
      names.map((n) => word(n)),
      entries(["ember"]),
    );
    expect(quiz.map((q) => q.word)).toEqual(["ember"]);
  });

  it("asks more often about words that aren't mastered yet", () => {
    const saved = names.map((n) => word(n, { mastery: n === "ember" ? "new" : "mastered" }));
    let first = 0;
    for (let i = 0; i < 400; i++)
      first += generateQuiz(saved, entries(names), 1)[0]?.word === "ember" ? 1 : 0;
    expect(first / 400).toBeGreaterThan(0.3); // 4 chances in 9, not 1 in 6
  });
});

describe("the word of the day", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("cycles through all Explore suggestions before repeating, even across a batch boundary", () => {
    const date = new Date(2027, 2, 14, 12);
    const deck = getDiscoveryWords(Infinity, 0, date);
    expect(deck).not.toContain(getWordOfTheDay(date));
    expect(new Set(deck).size).toBe(deck.length);
    const suggestions = [];
    for (let offset = 0; offset < deck.length + 6; offset += 6) {
      suggestions.push(...getDiscoveryWords(6, offset, date));
    }
    expect(suggestions).toEqual([...deck, ...deck].slice(0, suggestions.length));
  });

  it("stays all day, changes at midnight, and isn't repeated under Explore", () => {
    vi.setSystemTime(new Date(2027, 0, 5, 0, 1));
    const [morning, explore] = [getWordOfTheDay(), getDiscoveryWords(6)];
    vi.setSystemTime(new Date(2027, 0, 5, 23, 59));
    expect(getWordOfTheDay()).toBe(morning);
    expect(getDiscoveryWords(6)).toEqual(explore);
    vi.setSystemTime(new Date(2027, 0, 6, 0, 1));
    expect(getWordOfTheDay()).not.toBe(morning);
    expect(getDiscoveryWords(6)).not.toEqual(explore);
    for (let day = 1; day <= 200; day++) {
      vi.setSystemTime(new Date(2027, 0, day, 12));
      expect(new Set([...getDiscoveryWords(6), getWordOfTheDay()]).size).toBe(7);
    }
  });
});
