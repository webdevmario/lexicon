/**
 * localStorage that never throws. When the browser has no room (or storage is off), the value is held in
 * memory instead, so this tab carries on with the latest words until it's closed.
 */
export const DEFINITION_PREFIX = "lexicon-def:";

const held = new Map<string, string>();

/** Definitions are only a cache of the dictionary, so they make way for the words themselves. */
function dropDefinitions() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(DEFINITION_PREFIX)) localStorage.removeItem(key);
  }
}

export const storage = {
  getItem(key: string): string | null {
    const value = held.get(key);
    if (value !== undefined) return value;
    try {
      return localStorage.getItem(key);
    } catch {
      return null; // Storage is turned off, so nothing was ever saved
    }
  },

  setItem(key: string, value: string) {
    try {
      try {
        localStorage.setItem(key, value);
      } catch {
        dropDefinitions();
        localStorage.setItem(key, value);
      }
      held.delete(key);
    } catch (err) {
      console.error(`Couldn't keep ${key} in this browser`, err);
      held.set(key, value);
    }
  },

  /** Keep it for this tab only. */
  hold(key: string, value: string) {
    held.set(key, value);
  },

  removeItem(key: string) {
    held.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage is turned off, so there's nothing to remove
    }
  },

  /** True while the latest value is only in this tab's memory. */
  isHeld: (key: string) => held.has(key),
};
