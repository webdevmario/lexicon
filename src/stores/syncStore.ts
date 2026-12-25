import { create } from "zustand";

/** What the page says when the latest changes haven't reached the Mac. */
interface SyncStore {
  problem: "waiting" | "only-in-this-tab" | null;
}

export const useSyncStore = create<SyncStore>()(() => ({ problem: null }));
