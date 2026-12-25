// Lexicon's server: the built site from ./www next to this file, plus /api/sync, on
// 127.0.0.1:5590 (tailscale serve puts it at :8452). No dependencies; node runs it as is.
//
// - A path without a file extension that isn't a file (/saved) gets index.html, so deep links work.
// - /assets/ files have hashed names and are cached for a year; everything else revalidates.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openSync } from "./sync.mts";

const PORT = Number(process.env.PORT ?? 5590);
const ROOT = resolve(process.env.WWW ?? fileURLToPath(new URL("./www", import.meta.url)));

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function fileFor(urlPath: string): string | null {
  try {
    const full = normalize(join(ROOT, decodeURIComponent(urlPath)));
    return full.startsWith(ROOT + sep) && !full.includes("\0") ? full : null;
  } catch {
    return null;
  }
}

async function isFile(path: string) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

function plain(res: ServerResponse, status: number, text: string) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

const api = openSync();

async function handle(req: IncomingMessage, res: ServerResponse) {
  try {
    if (await api.handle(req, res)) return;
    if (req.method !== "GET" && req.method !== "HEAD") {
      return plain(res, 405, "Method not allowed");
    }

    let [path = "/"] = (req.url ?? "/").split("?");
    if (path.endsWith("/")) path += "index.html";
    let file = fileFor(path);
    if (!file) return plain(res, 400, "Bad path");
    if (!(await isFile(file))) {
      if (extname(path)) return plain(res, 404, "Not found");
      file = join(ROOT, "index.html");
    }

    res.writeHead(200, {
      "Content-Type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": file.startsWith(join(ROOT, "assets") + sep)
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    });
    if (req.method === "HEAD") return res.end();
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) plain(res, 500, "Server error");
    else res.destroy();
  }
}

createServer((req, res) => void handle(req, res)).listen(PORT, "127.0.0.1", () => {
  console.log(`Lexicon on http://127.0.0.1:${PORT} (serving ${ROOT})`);
});
