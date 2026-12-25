import type { MasteryLevel, QuizAttempt, SavedWord } from "@/types";
import type { WordList } from "@/stores/listStore";

/**
 * The collection as small documents, so two devices can change different things without
 * overwriting each other. Values are JSON strings, which makes them easy to compare.
 *
 *   word/<word>            saved word: id, savedAt, note, mastery
 *   quiz/<word>/<time>     one quiz answer
 *   list/<id>              list: name, createdAt, isDefault
 *   member/<id>/<word>     that word is in that list
 */
export type Docs = Map<string, string>;
export type Change = [key: string, value: string | null];

export interface Collection {
  words: Record<string, SavedWord>;
  order: string[];
  lists: WordList[];
}

const MASTERY: MasteryLevel[] = ["new", "learning", "familiar", "mastered"];

const keyOf = (...parts: (string | number)[]) => parts.map((p) => encodeURIComponent(p)).join("/");
const partsOf = (key: string) => {
  const [kind = "", name = "", rest = ""] = key.split("/").map(decodeURIComponent);
  return [kind, name, rest] as const;
};

export function toDocs({ words, lists }: Pick<Collection, "words" | "lists">): Docs {
  const docs: Docs = new Map();
  for (const w of Object.values(words)) {
    const { id, savedAt, note, mastery } = w;
    docs.set(keyOf("word", w.word), JSON.stringify({ id, savedAt, note, mastery }));
    for (const { timestamp, correct, questionType } of w.quizHistory) {
      docs.set(keyOf("quiz", w.word, timestamp), JSON.stringify({ correct, questionType }));
    }
  }
  for (const l of lists) {
    const { name, createdAt, isDefault } = l;
    docs.set(keyOf("list", l.id), JSON.stringify({ name, createdAt, isDefault }));
    for (const word of l.words) docs.set(keyOf("member", l.id, word), "{}");
  }
  return docs;
}

/** Quiz answers and list entries whose word or list is gone are dropped. */
export function fromDocs(docs: Docs): Collection {
  const words = new Map<string, SavedWord>();
  const lists = new Map<string, WordList>();
  for (const [key, value] of docs) {
    const [kind, name] = partsOf(key);
    if (kind === "word") {
      words.set(name, { ...JSON.parse(value), word: name, quizHistory: [] });
    } else if (kind === "list") {
      lists.set(name, { ...JSON.parse(value), id: name, words: [] });
    }
  }
  for (const [key, value] of docs) {
    const [kind, name, rest] = partsOf(key);
    if (kind === "quiz") {
      const attempt: QuizAttempt = { timestamp: Number(rest), ...JSON.parse(value) };
      words.get(name)?.quizHistory.push(attempt);
    } else if (kind === "member") {
      lists.get(name)?.words.push(rest);
    }
  }
  for (const w of words.values()) {
    w.quizHistory.sort((a, b) => a.timestamp - b.timestamp);
  }
  return {
    words: Object.fromEntries(words),
    order: [...words.values()].sort((a, b) => b.savedAt - a.savedAt).map((w) => w.word),
    lists: [...lists.values()].sort((a, b) => a.createdAt - b.createdAt),
  };
}

/** What to send so that someone holding `base` ends up with `now`. */
export function diff(base: Docs, now: Docs): Change[] {
  const changes: Change[] = [];
  for (const [key, value] of now) {
    if (base.get(key) !== value) changes.push([key, value]);
  }
  for (const key of base.keys()) {
    if (!now.has(key)) changes.push([key, null]);
  }
  return changes;
}

export function apply(docs: Docs, changes: Change[]): Docs {
  const next = new Map(docs);
  for (const [key, value] of changes) {
    if (value === null) next.delete(key);
    else next.set(key, value);
  }
  return next;
}

/**
 * A device's first sync: keep everything from both sides. Where both have the same word, the
 * higher mastery and the earlier save date win. Lists with the same name become one.
 */
export function mergeFirst(local: Docs, remote: Docs): Docs {
  const mine = fromDocs(local);
  const theirs = fromDocs(remote);

  const lists = mine.lists.map((l) => {
    if (remote.has(keyOf("list", l.id))) return l;
    const same = theirs.lists.find((t) => t.name === l.name);
    return same ? { ...l, id: same.id } : l;
  });

  const merged = new Map([...toDocs({ words: mine.words, lists }), ...remote]);
  for (const a of Object.values(mine.words)) {
    const key = keyOf("word", a.word);
    const saved = remote.get(key);
    if (!saved) continue;
    const b = JSON.parse(saved) as SavedWord;
    const mastery = MASTERY[Math.max(MASTERY.indexOf(a.mastery), MASTERY.indexOf(b.mastery), 0)];
    merged.set(
      key,
      JSON.stringify({
        id: b.id,
        savedAt: Math.min(a.savedAt, b.savedAt),
        note: b.note ?? a.note,
        mastery,
      }),
    );
  }
  return merged;
}
