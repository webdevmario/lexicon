import type { WordList } from "@/stores/listStore";
import type { MasteryLevel, QuizAttempt, SavedWord } from "@/types";

const MASTERY: readonly unknown[] = ["new", "learning", "familiar", "mastered"] satisfies MasteryLevel[];

type Fields = Record<string, unknown>;

const isRecord = (x: unknown): x is Fields => typeof x === "object" && x !== null && !Array.isArray(x);
const text = (x: unknown) => (typeof x === "string" && x ? x : undefined);
const time = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);

/** Words and list ids become keys in the database, which refuses a sync with one over 400 characters. */
function fitsKey(x: string) {
  try {
    return encodeURIComponent(x).length <= 180;
  } catch {
    return false; // Half of an emoji or the like, which can't be encoded
  }
}

function readWord(x: unknown): string | null {
  const word = text(x)?.trim().toLowerCase();
  return word && fitsKey(word) ? word : null;
}

function isAttempt(x: unknown): x is QuizAttempt {
  return isRecord(x) && time(x.timestamp) !== undefined && typeof x.correct === "boolean";
}

function readSaved(x: unknown): SavedWord | null {
  const word = isRecord(x) ? readWord(x.word) : null;
  if (!isRecord(x) || !word) return null;
  return {
    id: text(x.id) ?? `${word}-${Date.now()}`,
    word,
    savedAt: time(x.savedAt) ?? Date.now(),
    note: text(x.note),
    mastery: MASTERY.includes(x.mastery) ? (x.mastery as MasteryLevel) : "new",
    quizHistory: Array.isArray(x.quizHistory) ? x.quizHistory.filter(isAttempt) : [],
  };
}

function readList(x: unknown, i: number): WordList | null {
  if (!isRecord(x) || !text(x.name) || !Array.isArray(x.words)) return null;
  const id = text(x.id);
  return {
    id: id && fitsKey(id) ? id : `list-${Date.now()}-${i}`,
    name: text(x.name) ?? "",
    words: x.words.map(readWord).filter((w) => w !== null),
    createdAt: time(x.createdAt) ?? Date.now(),
  };
}

export interface ExportFile {
  words: SavedWord[];
  lists: WordList[];
  /** Entries that weren't words */
  unreadable: number;
}

/** Reads an export: `{ words, lists }`, or a plain array of words. Throws if the file isn't one. */
export function readExport(json: string): ExportFile {
  const file: unknown = JSON.parse(json);
  const { words, lists = [] }: Fields = Array.isArray(file) ? { words: file } : isRecord(file) ? file : {};
  if (!Array.isArray(words) || !Array.isArray(lists)) throw new Error("Not a Lexicon export.");
  const saved = words.map(readSaved).filter((w) => w !== null);
  return {
    words: saved,
    lists: lists.map(readList).filter((l) => l !== null),
    unreadable: words.length - saved.length,
  };
}
