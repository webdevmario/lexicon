import { useQuery } from "@tanstack/react-query";
import { fetchWord, WordNotFoundError } from "@/lib/api";
import type { WordEntry } from "@/types";

/** Shared query options so useQuery and useQueries share one cache entry per word. */
export function wordQueryOptions(word: string | undefined) {
  return {
    queryKey: ["word", word?.trim().toLowerCase()],
    queryFn: () => fetchWord(word!),
    enabled: !!word && word.trim().length > 0,
    staleTime: Infinity,
    retry: (count: number, error: Error) =>
      !(error instanceof WordNotFoundError) && count < 1,
  };
}

/**
 * Fetches and caches a word's definition data.
 * Cache persists for the session — avoids re-fetching the same word.
 */
export function useWordLookup(word: string | undefined) {
  return useQuery<WordEntry[], Error>(wordQueryOptions(word));
}
