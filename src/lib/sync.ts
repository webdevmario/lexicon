import { storage } from "@/lib/storage";
import { useListStore } from "@/stores/listStore";
import { useSyncStore } from "@/stores/syncStore";
import { useWordStore } from "@/stores/wordStore";
import { apply, diff, fromDocs, mergeFirst, toDocs, type Change, type Docs } from "@/lib/syncDocs";

/**
 * Keeps this device's words and lists matched with the central database (server/sync.mts).
 * The stores stay local-first: the app reads and writes localStorage as before, and this sends
 * the differences since the last sync and applies what other devices changed. Offline changes
 * go out on the next successful sync. If two devices change the same thing, the last to sync wins.
 */
const SYNC_KEY = "lexicon-sync";
const STORE_KEYS = ["lexicon-words", "lexicon-lists"];
const SAVE_DELAY = 400;
const POLL_EVERY = 30_000;

interface SyncState {
  /** Which database we synced with; null before the first sync */
  epoch: string | null;
  rev: number;
  /** What the database held at `rev` */
  base: Docs;
}

type Reply = { reset: true } | { reset?: false; epoch: string; rev: number; changes: Change[] };

const FRESH: SyncState = { epoch: null, rev: 0, base: new Map() };

function loadState(): SyncState {
  try {
    // If the words themselves are missing or unreadable, start over with a full merge.
    // Otherwise the empty collection would look like "everything was deleted".
    for (const key of STORE_KEYS) {
      if (!JSON.parse(storage.getItem(key) ?? "null")?.state) return FRESH;
    }
    const saved = JSON.parse(storage.getItem(SYNC_KEY) ?? "null");
    return saved ? { ...saved, base: new Map(saved.base) } : FRESH;
  } catch {
    return FRESH;
  }
}

function saveState({ epoch, rev, base }: SyncState) {
  const state = JSON.stringify({ epoch, rev, base: [...base] });
  // If the words didn't fit in this browser, its older copy of them mustn't be paired with this newer state:
  // the next visit would take the missing words for deleted ones, and delete them everywhere.
  if (STORE_KEYS.some(storage.isHeld)) storage.hold(SYNC_KEY, state);
  else storage.setItem(SYNC_KEY, state);
}

/** True while sync itself writes to the stores, so that doesn't trigger another sync */
let applying = false;

/** Pick up what another tab wrote (localStorage reads are synchronous, so this is too). */
function rehydrate() {
  applying = true;
  void useWordStore.persist.rehydrate();
  void useListStore.persist.rehydrate();
  applying = false;
}

function readLocal(): Docs {
  rehydrate();
  return toDocs({
    words: useWordStore.getState().words,
    lists: useListStore.getState().lists,
  });
}

function writeLocal(docs: Docs) {
  const { words, order, lists } = fromDocs(docs);
  applying = true;
  try {
    useWordStore.setState({ words, order });
    useListStore.setState({ lists });
  } finally {
    applying = false;
  }
}

async function post(body: object): Promise<Reply> {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Sync failed: ${res.status}`);
  return res.json();
}

/** One round trip. Returns true if there is more to send. */
async function syncOnce(): Promise<boolean> {
  const sent = readLocal();
  const { epoch, rev, base } = loadState();
  const first = epoch === null;
  const changes = first ? [] : diff(base, sent);

  const reply = await post({ epoch, since: rev, changes });
  if (reply.reset) {
    storage.removeItem(SYNC_KEY);
    return true;
  }

  // No awaits from here on: nothing may change between reading and writing.
  const now = readLocal();
  const newBase = apply(apply(base, changes), reply.changes);
  // Anything changed here while the request was out stays, and goes out next round
  const next = first
    ? mergeFirst(now, newBase)
    : apply(
        now,
        reply.changes.filter(([key]) => now.get(key) === sent.get(key)),
      );
  if (first || diff(now, next).length > 0) writeLocal(next);
  saveState({ epoch: reply.epoch, rev: reply.rev, base: newBase });
  return diff(newBase, readLocal()).length > 0;
}

async function syncAll() {
  for (let i = 0; i < 5 && (await syncOnce()); i++);
}

/** Only worth a message when something here hasn't reached the Mac. */
function reportProblem() {
  if (diff(loadState().base, readLocal()).length === 0) return;
  const kept = !STORE_KEYS.some(storage.isHeld);
  useSyncStore.setState({ problem: kept ? "waiting" : "only-in-this-tab" });
}

let running = false;
let again = false;

async function sync() {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      // One tab at a time
      if (navigator.locks) await navigator.locks.request(SYNC_KEY, syncAll);
      else await syncAll();
    } while (again);
    useSyncStore.setState({ problem: null });
  } catch (err) {
    // Offline or the server is down: changes wait here for the next try
    console.warn("Lexicon sync:", err);
    reportProblem();
  } finally {
    running = false;
  }
}

const syncNow = () => void sync();

export function startSync() {
  let timer: number | undefined;
  const onChange = () => {
    if (applying) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(syncNow, SAVE_DELAY);
  };
  useWordStore.subscribe(onChange);
  useListStore.subscribe(onChange);

  window.addEventListener("storage", (e) => {
    if (!e.key || !STORE_KEYS.includes(e.key)) return;
    rehydrate();
  });
  window.addEventListener("online", syncNow);
  document.addEventListener("visibilitychange", syncNow);
  window.setInterval(() => {
    if (document.visibilityState === "visible") syncNow();
  }, POLL_EVERY);

  syncNow();
}
