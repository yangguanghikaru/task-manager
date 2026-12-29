import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { createClient, type Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyAttachments, copyDatabase } from "@/lib/cloud-backup";
import { applyMigrations } from "@/lib/cloud-migrations";

// Turso と Vercel Blob にはつながない。一時的なフォルダーの、ファイルの DB を使う
let dir: string;
let source: Client;
let target: string; // 複製先の DB のファイル
const clients: Client[] = [];

// libsql は close() のあとも、メモリの片づけ（GC）までファイルを開いたままにする。
// Windows では開いているファイルを消せないので、消す前に GC を動かす
setFlagsFromString("--expose-gc");
const collectGarbage = runInNewContext("gc") as () => void;

function open(file: string): Client {
  const client = createClient({ url: `file:${file.replaceAll("\\", "/")}` });
  clients.push(client);
  return client;
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "cloud-backup-"));
  source = open(path.join(dir, "source.db"));
  target = path.join(dir, "cloud.db");
  await applyMigrations(source, "prisma/migrations");
});

afterEach(async () => {
  for (const client of clients.splice(0)) client.close();
  collectGarbage();
  await rm(dir, { recursive: true, force: true });
});

const AT = "2026-12-29T01:23:45.678+00:00";

// 全部の表に行を入れる（名前は架空）
async function insertRows(client: Client) {
  await client.batch(
    [
      `INSERT INTO "Project" ("id", "name", "memo", "updatedAt") VALUES (1, 'サンプル商事', '1行目
2行目 ''引用'' "二重"', '${AT}')`,
      `INSERT INTO "Person" ("id", "name", "isMe", "updatedAt") VALUES (1, '山田サンプル', 1, '${AT}')`,
      ...[1, 2, 3].map(
        (id) =>
          `INSERT INTO "Task" ("id", "title", "projectId", "assigneeId", "kind", "dueDate", "completedAt", "updatedAt") VALUES (${id}, 'サンプルのタスク${id}', 1, 1, 'NEW', ${id === 1 ? "NULL" : "'2026-12-31'"}, ${id === 2 ? `'${AT}'` : "NULL"}, '${AT}')`,
      ),
      `UPDATE "Task" SET "fixOfId" = 3 WHERE "id" = 1`,
      `INSERT INTO "Tag" ("id", "name", "keywords", "updatedAt") VALUES (1, 'サンプルタグ', 'あ
い', '${AT}')`,
      `INSERT INTO "_TagToTask" ("A", "B") VALUES (1, 2)`,
      `INSERT INTO "Record" ("id", "taskId", "body", "createdAt") VALUES (1, 1, '# 見出し

本文 😀', '${AT}')`,
      `INSERT INTO "Holiday" ("date", "name", "importedAt") VALUES ('2027-01-01', '元日', '${AT}')`,
      `INSERT INTO "GoogleAccount" ("id", "refreshToken", "scope", "connectedAt", "calendarId", "lastSyncError", "syncLockOwner", "syncLockUntil") VALUES (1, 'dummy-refresh', 'dummy-scope', '${AT}', 'dummy-calendar', '失敗の文', 'dummy-owner', '${AT}')`,
    ],
    "write",
  );
  await insertAttachment(client, 1, "a.png", 3);
}

const insertAttachment = (
  client: Client,
  id: number,
  name: string,
  size: number,
) =>
  client.execute(
    `INSERT INTO "Attachment" ("id", "recordId", "fileName", "mimeType", "path", "size", "createdAt") VALUES (?, 1, 'サンプル.png', 'image/png', ?, ?, ?)`,
    [id, name, size, AT],
  );

async function names(client: Client, type: "table" | "index") {
  const { rows } = await client.execute(
    `SELECT "name" FROM sqlite_master WHERE "type" = '${type}' ORDER BY "name"`,
  );
  return rows.map((row) => String(row.name));
}

async function rowsOf(client: Client, table: string) {
  const { rows } = await client.execute(
    `SELECT * FROM "${table}" ORDER BY rowid`,
  );
  return rows.map((row) => ({ ...row }));
}

describe("copyDatabase", () => {
  it("CB1 GoogleAccount の3つの列のほかは、全部の表の全部の行が同じ", async () => {
    await insertRows(source);

    await copyDatabase(source, target);

    const copy = open(target);
    for (const table of await names(source, "table")) {
      const expected = await rowsOf(source, table);
      expect(expected.length, table).toBeGreaterThan(0);
      if (table === "GoogleAccount") {
        Object.assign(expected[0], {
          refreshToken: null,
          syncLockOwner: null,
          syncLockUntil: null,
        });
      }
      expect(await rowsOf(copy, table), table).toEqual(expected);
    }
  });

  it("CB2 複製のほうだけ、連携の鍵とロックを空にする", async () => {
    await insertRows(source);
    const before = await rowsOf(source, "GoogleAccount");

    await copyDatabase(source, target);

    expect(await rowsOf(open(target), "GoogleAccount")).toEqual([
      expect.objectContaining({
        refreshToken: null,
        syncLockOwner: null,
        syncLockUntil: null,
        calendarId: "dummy-calendar",
      }),
    ]);
    expect(await rowsOf(source, "GoogleAccount")).toEqual(before);
    expect(before[0].refreshToken).toBe("dummy-refresh");
  });

  it("CB3 消したタスクの番号は、複製のほうでも使わない", async () => {
    await insertRows(source);
    await source.execute(`DELETE FROM "Task" WHERE "id" = 3`);

    await copyDatabase(source, target);

    const { rows } = await open(target).execute(
      `INSERT INTO "Task" ("title", "projectId", "assigneeId", "kind", "updatedAt") VALUES ('足したタスク', 1, 1, 'NEW', '${AT}') RETURNING "id"`,
    );
    expect(rows[0].id).toBe(4);
  });

  it("CB4 表とインデックスの名前が、元と同じ", async () => {
    await copyDatabase(source, target);

    const copy = open(target);
    expect(await names(copy, "table")).toEqual(await names(source, "table"));
    expect(await names(copy, "index")).toEqual(await names(source, "index"));
    expect((await names(copy, "index")).length).toBeGreaterThan(0);
  });
});

describe("copyAttachments", () => {
  const TOKEN = "dummy-blob-token";
  const BYTES = new Uint8Array([1, 2, 3]);
  let uploads: string;

  beforeEach(async () => {
    uploads = path.join(dir, "uploads");
    await insertRows(source);
    await source.execute(`DELETE FROM "Attachment"`);
  });

  it("CB5 1件目の取得が失敗しても、2件目は書く。失敗は1件目の id だけ", async () => {
    await insertAttachment(source, 11, "a.png", 3);
    await insertAttachment(source, 12, "b.png", 3);
    const fetchFile = vi.fn(async (name: string) => {
      if (name === "a.png") throw new Error("取得の失敗");
      return BYTES;
    });

    const result = await copyAttachments(source, uploads, TOKEN, fetchFile);

    expect(result).toEqual({ kind: "done", copied: 1, failedIds: [11] });
    expect(await readdir(uploads)).toEqual(["b.png"]);
    expect(new Uint8Array(await readFile(path.join(uploads, "b.png")))).toEqual(
      BYTES,
    );
    expect(fetchFile.mock.calls).toEqual([
      ["a.png", TOKEN],
      ["b.png", TOKEN],
    ]);
  });

  it("CB6 取ったバイト数が size と違えば、失敗に入る", async () => {
    await insertAttachment(source, 11, "a.png", 4);

    const result = await copyAttachments(
      source,
      uploads,
      TOKEN,
      async () => BYTES,
    );

    expect(result).toEqual({ kind: "done", copied: 0, failedIds: [11] });
  });

  it("CB7 path が ../a.png なら、書かずに失敗に入る", async () => {
    await insertAttachment(source, 11, "../a.png", 3);
    const before = await readdir(dir);

    const result = await copyAttachments(
      source,
      uploads,
      TOKEN,
      async () => BYTES,
    );

    expect(result).toEqual({ kind: "done", copied: 0, failedIds: [11] });
    expect((await readdir(dir)).filter((name) => name !== "uploads")).toEqual(
      before,
    );
    expect(await readdir(uploads)).toEqual([]);
  });

  it("CB8 添付が0件なら、鍵がなくても成功", async () => {
    const result = await copyAttachments(source, uploads, undefined, vi.fn());

    expect(result).toEqual({ kind: "done", copied: 0, failedIds: [] });
  });

  it("CB9 添付があるのに鍵がなければ、Blob を呼ばず、鍵がないと返す", async () => {
    await insertAttachment(source, 11, "a.png", 3);
    const fetchFile = vi.fn();

    const result = await copyAttachments(source, uploads, undefined, fetchFile);

    expect(result).toEqual({ kind: "no_token" });
    expect(fetchFile).not.toHaveBeenCalled();
  });
});
