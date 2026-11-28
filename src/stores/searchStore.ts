import { create } from "zustand";

/** Open state for the search modal, so any page can open it without changing routes. */
interface SearchStore {
  isOpen: boolean;
  word: string;
  open: (word?: string) => void;
  close: () => void;
}

export const useSearchStore = create<SearchStore>()((set) => ({
  isOpen: false,
  word: "",
  open: (word = "") => set({ isOpen: true, word }),
  close: () => set({ isOpen: false, word: "" }),
}));
