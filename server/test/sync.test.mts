import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { openSync } from "../sync.mts";

interface Reply {
  epoch: string;
  rev: number;
  changes: [string, string | null][];
}

async function start(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "lexicon-"));
  const api = openSync(dir);
  const server = createServer((req, res) => void api.handle(req, res));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => {
    server.close();
    api.close();
    rmSync(dir, { recursive: true });
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/sync`;
  return (body: unknown, type = "application/json") =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": type },
      body: JSON.stringify(body),
    });
}

test("one device's change and delete reach another", async (t) => {
  const post = await start(t);
  const a = (await (
    await post({ epoch: null, since: 0, changes: [["word/ember", '{"a":1}']] })
  ).json()) as Reply;
  const b = (await (await post({ epoch: null, since: 0, changes: [] })).json()) as Reply;
  assert.deepEqual(b.changes, [["word/ember", '{"a":1}']]);

  await post({ epoch: a.epoch, since: a.rev, changes: [["word/ember", null]] });
  const b2 = (await (await post({ epoch: b.epoch, since: b.rev, changes: [] })).json()) as Reply;
  assert.deepEqual(b2.changes, [["word/ember", null]]);
});

test("sending the same value again is not a new revision", async (t) => {
  const post = await start(t);
  const body = { epoch: null, since: 0, changes: [["word/ember", "{}"]] };
  const one = (await (await post(body)).json()) as Reply;
  const two = (await (await post(body)).json()) as Reply;
  assert.equal(two.rev, one.rev);
});

test("a device from another database, or ahead of this one, is reset and not applied", async (t) => {
  const post = await start(t);
  const changes = [["word/ember", "{}"]];
  assert.deepEqual(await (await post({ epoch: "other", since: 0, changes })).json(), {
    reset: true,
  });
  assert.deepEqual(await (await post({ epoch: null, since: 9, changes })).json(), {
    reset: true,
  });
  const now = (await (await post({ epoch: null, since: 0, changes: [] })).json()) as Reply;
  assert.equal(now.rev, 0);
});

test("bad requests are refused", async (t) => {
  const post = await start(t);
  const ok = { epoch: null, since: 0, changes: [] };
  assert.equal((await post(ok, "text/plain")).status, 415);
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ ...ok, changes: [["other/x", "{}"]] })).status, 400);
  assert.equal((await post({ ...ok, changes: [["word/x", "nope"]] })).status, 400);
  assert.equal((await post({ ...ok, changes: [["word/%E0%A4%A", "{}"]] })).status, 400);
});
