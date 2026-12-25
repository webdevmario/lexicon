import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { readExport } from "@/lib/exportFile";
import { storage } from "@/lib/storage";
import type { MasteryLevel, QuizAttempt, SavedWord } from "@/types";
import { useListStore } from "@/stores/listStore";

interface WordStore {
  /** All saved words keyed by word string for fast lookup */
  words: Record<string, SavedWord>;

  /** Ordered list of word strings (most recent first) */
  order: string[];

  /** Save/heart a word */
  saveWord: (word: string) => void;

  /** Remove a word from saved */
  removeWord: (word: string) => void;

  /** Check if a word is saved */
  isSaved: (word: string) => boolean;

  /** Update mastery level */
  setMastery: (word: string, level: MasteryLevel) => void;

  /** Add a note to a word */
  setNote: (word: string, note: string) => void;

  /** Record a quiz attempt */
  addQuizAttempt: (word: string, attempt: QuizAttempt) => void;

  /** Get all saved words as an array (ordered) */
  getSavedWords: () => SavedWord[];

  /** Total count */
  count: () => number;

  /** Export saved words and lists as a portable JSON string */
  exportData: () => string;

  /** Import words (and lists, if present) from a JSON string; merges, doesn't overwrite. Throws if it isn't an export */
  importData: (json: string) => { added: number; skipped: number; unreadable: number };
}

export const useWordStore = create<WordStore>()(
  persist(
    (set, get) => ({
      words: {},
      order: [],

      saveWord: (word: string) => {
        const lower = word.toLowerCase();
        if (get().words[lower]) return;

        const entry: SavedWord = {
          id: `${lower}-${Date.now()}`,
          word: lower,
          savedAt: Date.now(),
          mastery: "new",
          quizHistory: [],
        };

        set((state) => ({
          words: { ...state.words, [lower]: entry },
          order: [lower, ...state.order],
        }));
      },

      removeWord: (word: string) => {
        const lower = word.toLowerCase();
        set((state) => {
          const rest = { ...state.words };
          delete rest[lower];
          return {
            words: rest,
            order: state.order.filter((w) => w !== lower),
          };
        });
      },

      isSaved: (word: string) => !!get().words[word.toLowerCase()],

      setMastery: (word: string, level: MasteryLevel) => {
        const lower = word.toLowerCase();
        set((state) => {
          const existing = state.words[lower];
          if (!existing) return state;
          return {
            words: {
              ...state.words,
              [lower]: { ...existing, mastery: level },
            },
          };
        });
      },

      setNote: (word: string, note: string) => {
        const lower = word.toLowerCase();
        set((state) => {
          const existing = state.words[lower];
          if (!existing) return state;
          return {
            words: {
              ...state.words,
              [lower]: { ...existing, note },
            },
          };
        });
      },

      addQuizAttempt: (word: string, attempt: QuizAttempt) => {
        const lower = word.toLowerCase();
        set((state) => {
          const existing = state.words[lower];
          if (!existing) return state;

          const history = [...existing.quizHistory, attempt];

          // Auto-update mastery based on recent performance
          const recent = history.slice(-5);
          const correctRate = recent.filter((a) => a.correct).length / recent.length;

          let mastery: MasteryLevel = existing.mastery;
          if (history.length >= 3 && correctRate >= 0.8) mastery = "mastered";
          else if (history.length >= 2 && correctRate >= 0.6) mastery = "familiar";
          else if (history.length >= 1) mastery = "learning";

          return {
            words: {
              ...state.words,
              [lower]: { ...existing, quizHistory: history, mastery },
            },
          };
        });
      },

      getSavedWords: () => {
        const state = get();
        return state.order.map((w) => state.words[w]).filter((w): w is SavedWord => !!w);
      },

      count: () => get().order.length,

      exportData: () => {
        const state = get();
        const exportPayload = {
          version: 2,
          exportedAt: new Date().toISOString(),
          words: state.order.map((w) => state.words[w]).filter((w): w is SavedWord => !!w),
          lists: useListStore.getState().lists,
        };
        return JSON.stringify(exportPayload, null, 2);
      },

      importData: (json: string) => {
        const { words: incoming, lists, unreadable } = readExport(json);
        const words = { ...get().words };
        const order = [...get().order];
        let added = 0;
        for (const entry of incoming) {
          if (words[entry.word]) continue;
          words[entry.word] = entry;
          order.unshift(entry.word);
          added++;
        }

        set({ words, order });
        useListStore.getState().mergeLists(lists);
        return { added, skipped: incoming.length - added, unreadable };
      },
    }),
    {
      name: "lexicon-words",
      storage: createJSONStorage(() => storage),
    },
  ),
);
