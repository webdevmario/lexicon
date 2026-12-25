import { DEFINITION_PREFIX } from "@/lib/storage";
import type { WordEntry } from "@/types";

const API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en";

/** The API has no entry for this word. Not worth retrying. */
export class WordNotFoundError extends Error {}

/*
 * dictionaryapi.dev starts answering 429 after ~20 quick requests, and the
 * Saved and Practice pages look up every saved word. So: definitions are
 * cached in localStorage (they never change), at most 3 requests run at
 * once, and a 429 is retried with backoff.
 */

function readCache(word: string): WordEntry[] | null {
  try {
    const raw = localStorage.getItem(DEFINITION_PREFIX + word);
    return raw ? (JSON.parse(raw) as WordEntry[]) : null;
  } catch {
    return null;
  }
}

function writeCache(word: string, entries: WordEntry[]) {
  try {
    localStorage.setItem(DEFINITION_PREFIX + word, JSON.stringify(entries));
  } catch {
    // Storage full or blocked: the in-memory query cache still works.
  }
}

const MAX_IN_FLIGHT = 3;
let inFlight = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  inFlight++;
  try {
    return await fn();
  } finally {
    inFlight--;
    waiting.shift()?.();
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(word: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await withSlot(() => fetch(`${API_BASE}/${encodeURIComponent(word)}`));
    if (response.status !== 429 || attempt >= 4) return response;
    const retryAfter = Number(response.headers.get("Retry-After"));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 1500 * 2 ** attempt);
  }
}

/**
 * Fetches word data from the Free Dictionary API.
 * Returns an array of entries (a word can have multiple entries).
 */
export async function fetchWord(word: string): Promise<WordEntry[]> {
  const trimmed = word.trim().toLowerCase();
  if (!trimmed) throw new Error("Please enter a word to look up.");

  const cached = readCache(trimmed);
  if (cached) return cached;

  const response = await request(trimmed).catch((err: unknown) => {
    console.error(`Couldn't look up "${trimmed}"`, err);
    throw new Error("Can't reach the dictionary. Check your connection and try again.", { cause: err });
  });

  if (response.status === 404) {
    throw new WordNotFoundError(`No definitions found for "${trimmed}".`);
  }

  if (response.status === 429) {
    throw new Error("The dictionary is busy. Try again in a minute.");
  }

  if (!response.ok) {
    throw new Error("Something went wrong. Please try again.");
  }

  const entries = (await response.json()) as WordEntry[];
  writeCache(trimmed, entries);
  return entries;
}

/**
 * Gets the first available audio URL from a word's phonetics.
 */
export function getAudioUrl(entry: WordEntry): string | undefined {
  return entry.phonetics.find((p) => p.audio && p.audio.length > 0)?.audio;
}

/**
 * Gets the best phonetic text available.
 */
export function getPhoneticText(entry: WordEntry): string | undefined {
  return entry.phonetics.find((p) => p.text && p.text.length > 0)?.text ?? undefined;
}
