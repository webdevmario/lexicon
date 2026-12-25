// The real sync server over a throwaway database, and a pretend dictionary.
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vi } from "vitest";
import { openSync } from "../server/sync.mts";
import type { WordEntry } from "@/types";

const realFetch = globalThis.fetch;

/** "down" never answers, a number fails with that status, null answers as usual. */
type Trouble = "down" | number | null;

export const entryFor = (word: string): WordEntry => ({
  word,
  phonetics: [{ text: `/${word}/` }, { audio: `https://example.com/${word}.mp3` }],
  meanings: [
    {
      partOfSpeech: "noun",
      definitions: [{ definition: `What ${word} means`, example: `A ${word}.` }],
      synonyms: [`${word.slice(0, 3)}ish`],
    },
  ],
});

export async function startMac() {
  const dir = mkdtempSync(join(tmpdir(), "lexicon-page-"));
  const api = openSync(dir);
  const server = createServer((req, res) => void api.handle(req, res));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/sync`;

  const mac = { trouble: null as Trouble, dictionary: null as Trouble, lookups: [] as string[] };
  const fail = (trouble: Trouble) =>
    trouble === "down"
      ? Promise.reject(new TypeError("Failed to fetch"))
      : trouble && Promise.resolve(new Response("{}", { status: trouble }));

  const send = (body: BodyInit | null | undefined) =>
    realFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ?? null });

  vi.stubGlobal("fetch", (path: string, init?: RequestInit) => {
    if (path === "/api/sync") return fail(mac.trouble) || send(init?.body);
    const word = decodeURIComponent(path.split("/").at(-1) ?? "");
    mac.lookups.push(word);
    if (word.startsWith("zz")) return Promise.resolve(new Response("{}", { status: 404 }));
    return fail(mac.dictionary) || Promise.resolve(Response.json([entryFor(word)]));
  });

  return Object.assign(mac, {
    /** Everything the database holds, as another device would first see it. */
    async docs(): Promise<Map<string, string>> {
      const reply = (await (await send('{"epoch":null,"since":0,"changes":[]}')).json()) as {
        changes: [string, string | null][];
      };
      return new Map(reply.changes.filter((c): c is [string, string] => c[1] !== null));
    },
    async put(...changes: [string, string | null][]) {
      const res = await send(JSON.stringify({ epoch: null, since: 0, changes }));
      if (!res.ok) throw new Error(await res.text());
    },
    async stop() {
      await new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      });
      api.close();
      rmSync(dir, { recursive: true, force: true });
    },
  });
}

/** Makes localStorage refuse what `refuse` says, as a full browser does. */
export function limitStorage(refuse: (key: string, value: string) => boolean) {
  // oxlint-disable-next-line typescript/unbound-method -- called on the storage it was meant for, below
  const setItem = Storage.prototype.setItem;
  return vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (refuse(key, value)) throw new DOMException("full", "QuotaExceededError");
    setItem.call(this, key, value);
  });
}
