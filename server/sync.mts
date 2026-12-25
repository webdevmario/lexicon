// The central database, behind POST /api/sync. One SQLite table of small JSON documents
// (a word, a quiz answer, a list, a word in a list; see src/lib/sync.ts for the keys).
// Every write gets the next revision number, so a device asks for "everything since N".
// A deleted document keeps its row with a NULL value so other devices hear about it.
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const MAX_BODY = 8 * 1024 * 1024;
const KEY = /^(word|quiz|list|member)\/[^\s]{1,400}$/;

type Change = [key: string, value: string | null];

export function defaultDataDir() {
  return process.env.DATA_DIR ?? join(homedir(), "Library/Application Support/lexicon");
}

export function openSync(dataDir = defaultDataDir()) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, "lexicon.db"), { timeout: 5000 });
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

  function transaction<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  transaction(() => {
    const { user_version } = db.prepare("PRAGMA user_version").get() as {
      user_version: number;
    };
    if (user_version < 1) {
      db.exec(`
        CREATE TABLE docs (
          key TEXT PRIMARY KEY,
          value TEXT,               -- JSON, or NULL once deleted
          rev INTEGER NOT NULL
        ) STRICT;
        CREATE INDEX docs_rev ON docs (rev);
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
        PRAGMA user_version = 1;
      `);
      // Names this database, so a device can tell if it was ever replaced by a new one
      db.prepare("INSERT INTO meta VALUES ('epoch', ?)").run(randomUUID());
    }
  });

  const { value: epoch } = db.prepare("SELECT value FROM meta WHERE key = 'epoch'").get() as {
    value: string;
  };
  const maxRev = db.prepare("SELECT coalesce(max(rev), 0) AS rev FROM docs");
  const getDoc = db.prepare("SELECT value FROM docs WHERE key = ?");
  const putDoc = db.prepare(
    `INSERT INTO docs (key, value, rev) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, rev = excluded.rev`,
  );
  const docsSince = db.prepare("SELECT key, value FROM docs WHERE rev > ? ORDER BY rev");

  function sync(body: unknown) {
    const { epoch: theirs, since, changes } = validate(body);
    return transaction(() => {
      let { rev } = maxRev.get() as { rev: number };
      // The device last synced with another database, or a newer copy of this one:
      // it has to start over with a full merge instead of sending differences.
      if ((theirs !== null && theirs !== epoch) || since > rev) return { reset: true };

      for (const [key, value] of changes) {
        const current = getDoc.get(key) as { value: string | null } | undefined;
        if ((current?.value ?? null) === value) continue;
        putDoc.run(key, value, ++rev);
      }
      const docs = docsSince.all(since) as { key: string; value: string | null }[];
      return { epoch, rev, changes: docs.map((d): Change => [d.key, d.value]) };
    });
  }

  /** Handles /api/* requests. Returns false if the path isn't an API path. */
  async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const [path = "/"] = (req.url ?? "/").split("?");
    if (!path.startsWith("/api/")) return false;
    try {
      if (path !== "/api/sync") throw new HttpError(404, "No such API path.");
      if (req.method !== "POST") throw new HttpError(405, "Use POST.");
      json(res, 200, sync(await readJson(req)));
    } catch (err) {
      if (err instanceof HttpError) {
        json(res, err.status, { error: err.message });
      } else {
        console.error(err);
        json(res, 500, { error: "Something went wrong on the server." });
      }
    }
    return true;
  }

  return { handle, close: () => db.close() };
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  // Requiring JSON also stops other websites from posting here (no CORS headers are sent)
  if (!String(req.headers["content-type"] ?? "").startsWith("application/json")) {
    throw new HttpError(415, "Send JSON.");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "Too big.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Not valid JSON.");
  }
}

function validate(body: unknown) {
  const { epoch, since, changes } = (body ?? {}) as Record<string, unknown>;
  const ok =
    (epoch === null || typeof epoch === "string") &&
    Number.isSafeInteger(since) &&
    (since as number) >= 0 &&
    Array.isArray(changes) &&
    changes.every(isChange);
  if (!ok) throw new HttpError(400, "Bad sync request.");
  return { epoch, since, changes } as {
    epoch: string | null;
    since: number;
    changes: Change[];
  };
}

/** Every device decodes every key, so one that can't be decoded would stop them all from syncing. */
function decodes(key: string) {
  try {
    decodeURIComponent(key);
    return true;
  } catch {
    return false;
  }
}

function isChange(c: unknown): c is Change {
  if (!Array.isArray(c) || c.length !== 2) return false;
  const [key, value] = c;
  if (typeof key !== "string" || !KEY.test(key) || !decodes(key)) return false;
  if (value === null) return true;
  if (typeof value !== "string") return false;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}
