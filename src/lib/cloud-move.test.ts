import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { createClient, type Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "@/lib/cloud-migrations";
import { moveToCloud } from "@/lib/cloud-move";

// Turso と Vercel Blob にはつながない。一時的なファイルの DB を2つ使う
let dir: string;
let uploadsDir: string;
let source: Client;
let dest: Client;
const upload = vi.fn();
const remove = vi.fn();

// libsql は close() のあとも、GC までファイルを開いたままにする（cloud-backup.test.ts と同じ）
setFlagsFromString("--expose-gc");
const collectGarbage = runInNewContext("gc") as () => void;

const CREATED = "2026-12-01T01:23:45.678+00:00";
const UPDATED = "2026-12-29T09:08:07.006+00:00";
const BYTES = new Uint8Array([1, 2, 3]);

const task = (
  id: number,
  projectId: number,
  assigneeId: number,
  requesterId: number | null,
) =>
  `INSERT INTO "Task" ("id", "title", "projectId", "assigneeId", "requesterId", "kind", "dueDate", "completedAt", "createdAt", "updatedAt") VALUES (${id}, 'サンプルのタスク${id}', ${projectId}, ${assigneeId}, ${requesterId ?? "NULL"}, 'FIX', '2026-12-31', '${UPDATED}', '${CREATED}', '${UPDATED}')`;

// プロジェクト1（個人）を移す。2 は業務、3 は移さない個人のプロジェクト（名前は架空）
const SOURCE_ROWS = [
  ...[
    [1, "サンプル個人", "PERSONAL"],
    [2, "サンプル業務", "WORK"],
    [3, "サンプル別の個人", "PERSONAL"],
  ].map(
    ([id, name, category]) =>
      `INSERT INTO "Project" ("id", "name", "category", "memo", "createdAt", "updatedAt") VALUES (${id}, '${name}', '${category}', '1行目
2行目', '${CREATED}', '${UPDATED}')`,
  ),
  ...["自分", "担当A", "依頼B", "関係なし"].map(
    (name, i) =>
      `INSERT INTO "Person" ("id", "name", "isMe", "createdAt", "updatedAt") VALUES (${i + 1}, 'サンプル${name}', ${i === 0 ? 1 : 0}, '${CREATED}', '${UPDATED}')`,
  ),
  task(10, 1, 2, 3),
  task(11, 1, 2, null),
  task(12, 1, 2, null),
  task(20, 3, 4, null),
  task(30, 2, 4, null),
  `UPDATE "Task" SET "fixOfId" = 20 WHERE "id" = 10`, // 移さないタスクを指す
  `UPDATE "Task" SET "fixOfId" = 12 WHERE "id" = 11`, // 移すタスクを指す
  ...[1, 2].map(
    (id) =>
      `INSERT INTO "Tag" ("id", "name", "keywords", "createdAt", "updatedAt") VALUES (${id}, 'サンプルタグ${id}', 'あ
い', '${CREATED}', '${UPDATED}')`,
  ),
  `INSERT INTO "_TagToTask" ("A", "B") VALUES (1, 10), (2, 20)`,
  `INSERT INTO "Record" ("id", "taskId", "body", "createdAt", "editedAt") VALUES (100, 10, '# 見出し

本文 😀', '${CREATED}', '${UPDATED}'), (101, 20, '移さない記録', '${CREATED}', NULL)`,
  // 101 の添付は、ファイルがない。移さないので、確かめなくてよい
  `INSERT INTO "Attachment" ("id", "recordId", "fileName", "mimeType", "path", "size", "createdAt") VALUES (1000, 100, 'サンプル.png', 'image/png', 'a.png', 3, '${CREATED}'), (1001, 101, 'なし.png', 'image/png', 'b.png', 3, '${CREATED}')`,
  `INSERT INTO "Holiday" ("date", "name", "importedAt") VALUES ('2027-01-01', '元日', '${CREATED}')`,
  `INSERT INTO "GoogleAccount" VALUES (1, 'dummy-refresh', 'dummy-scope', '${CREATED}', '${CREATED}', 'dummy-calendar', '${UPDATED}', '失敗の文', 'dummy-owner', '${UPDATED}')`,
];

beforeEach(async () => {
  vi.resetAllMocks();
  dir = await mkdtemp(path.join(tmpdir(), "cloud-move-"));
  uploadsDir = path.join(dir, "uploads");
  await mkdir(uploadsDir);
  await writeFile(path.join(uploadsDir, "a.png"), BYTES);
  [source, dest] = ["source.db", "dest.db"].map((file) =>
    createClient({ url: `file:${path.join(dir, file).replaceAll("\\", "/")}` }),
  );
  await applyMigrations(source, "prisma/migrations");
  await applyMigrations(dest, "prisma/migrations");
  // 手元の DB は、流したマイグレーションを Prisma の表で持つ
  await source.batch(
    [
      `CREATE TABLE "_prisma_migrations" ("migration_name" TEXT NOT NULL, "finished_at" DATETIME, "rolled_back_at" DATETIME)`,
      `INSERT INTO "_prisma_migrations" SELECT "name", "appliedAt", NULL FROM "_cloud_migrations"`,
      `DROP TABLE "_cloud_migrations"`,
      ...SOURCE_ROWS,
    ],
    "write",
  );
});

afterEach(async () => {
  source.close();
  dest.close();
  collectGarbage();
  await rm(dir, { recursive: true, force: true });
});

const TABLES = [
  "Project",
  "Person",
  "Task",
  "Record",
  "Attachment",
  "Tag",
  "_TagToTask",
  "GoogleAccount",
  "Holiday",
];

async function rowsOf(client: Client, table: string, where = "1") {
  const { rows } = await client.execute(
    `SELECT * FROM "${table}" WHERE ${where} ORDER BY rowid`,
  );
  return rows.map((row) => ({ ...row }));
}

async function dump(client: Client) {
  const all: Record<string, unknown[]> = {};
  for (const table of TABLES) all[table] = await rowsOf(client, table);
  return all;
}

const move = (projectIds = [1]) =>
  moveToCloud({
    source,
    dest,
    projectIds,
    uploadsDir,
    blobToken: "dummy-blob-token",
    upload,
    remove,
  });

// 何も書かずに止まることを確かめる
async function expectStopped(projectIds?: number[]) {
  const before = await dump(dest);
  const result = await move(projectIds);
  expect(result).toEqual({ kind: "stopped", reason: expect.any(String) });
  expect(await dump(dest)).toEqual(before);
  expect(upload).not.toHaveBeenCalled();
  return (result as { reason: string }).reason;
}

const ids = (rows: Record<string, unknown>[]) => rows.map((row) => row.id);

describe("moveToCloud", () => {
  it("MV1 指定したプロジェクトの分だけが、同じ値で入る。元の DB は変わらない", async () => {
    const before = await dump(source);

    const result = await move();

    expect(result).toMatchObject({
      kind: "done",
      counts: {
        Project: 1,
        Person: 3,
        Task: 3,
        Record: 1,
        Attachment: 1,
        Tag: 1,
        _TagToTask: 1,
        GoogleAccount: 1,
      },
    });
    const moved = await dump(dest);
    expect(moved.Project).toEqual(await rowsOf(source, "Project", "id = 1"));
    expect(moved.Person).toEqual(await rowsOf(source, "Person", "id <= 3"));
    const tasks = await rowsOf(source, "Task", `"projectId" = 1`);
    tasks[0].fixOfId = null; // MV3
    expect(moved.Task).toEqual(tasks);
    expect(moved.Record).toEqual(await rowsOf(source, "Record", "id = 100"));
    expect(moved.Attachment).toEqual(
      await rowsOf(source, "Attachment", "id = 1000"),
    );
    expect(moved.Tag).toEqual(await rowsOf(source, "Tag", "id = 1"));
    expect(moved._TagToTask).toEqual([{ A: 1, B: 10 }]);
    expect(moved.Holiday).toEqual([]);
    expect(upload.mock.calls).toEqual([["a.png", expect.anything()]]);
    expect(new Uint8Array(upload.mock.calls[0][1])).toEqual(BYTES);
    expect(remove).not.toHaveBeenCalled();
    expect(await dump(source)).toEqual(before);
  });

  it("MV2 人は、自分（タスクがなくても）と、移すタスクの担当者・依頼者だけ", async () => {
    await move();

    // 1 は自分（移すタスクの担当者でも依頼者でもない）、2 は担当者、3 は依頼者
    expect(ids(await rowsOf(dest, "Person"))).toEqual([1, 2, 3]);
  });

  it("MV3 移さないタスクを指す fixOfId は null にし、件数を返す", async () => {
    const result = await move();

    expect(result).toMatchObject({ clearedFixOfCount: 1 });
    const tasks = await rowsOf(dest, "Task");
    expect(tasks.map((row) => [row.id, row.fixOfId])).toEqual([
      [10, null],
      [11, 12],
      [12, null],
    ]);
  });

  it("MV4 GoogleAccount は calendarId だけが入る", async () => {
    await move();

    expect(await rowsOf(dest, "GoogleAccount")).toEqual([
      {
        id: 1,
        refreshToken: null,
        scope: null,
        connectedAt: null,
        invalidAt: null,
        calendarId: "dummy-calendar",
        lastSyncAt: null,
        lastSyncError: null,
        syncLockOwner: null,
        syncLockUntil: null,
      },
    ]);
  });

  it("MV5 業務のプロジェクトを含めば、何も書かずに止まる", async () => {
    expect(await expectStopped([1, 2])).toContain("業務");
  });

  it("MV6 移す先に人が1人いれば、何も書かずに止まる", async () => {
    await dest.execute(
      `INSERT INTO "Person" ("name", "updatedAt") VALUES ('サンプル先客', '${UPDATED}')`,
    );

    expect(await expectStopped()).toContain("Person");
  });

  it("MV7 添付のファイルがなければ、Blob にも DB にも書かずに止まる", async () => {
    await unlink(path.join(uploadsDir, "a.png"));

    expect(await expectStopped()).toContain("1000");
  });

  it("MV8 DB に入れるのに失敗したら、DB は0件のまま、上げたファイルを消す", async () => {
    // 最後のほうで入れる表で、わざと失敗させる
    await dest.execute(
      `CREATE TRIGGER "fail" BEFORE INSERT ON "Attachment" BEGIN SELECT RAISE(ABORT, 'わざと失敗'); END`,
    );

    const result = await move();

    expect(result).toMatchObject({ kind: "db_failed", notRemovedCount: 0 });
    for (const [table, rows] of Object.entries(await dump(dest))) {
      expect(rows, table).toEqual([]);
    }
    expect(upload).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls).toEqual([["a.png"]]);
  });

  it("MV9 マイグレーションが違えば、何も書かずに止まる", async () => {
    await dest.execute(
      `DELETE FROM "_cloud_migrations" WHERE "name" = (SELECT max("name") FROM "_cloud_migrations")`,
    );

    expect(await expectStopped()).toContain("マイグレーション");
  });

  it("MV10 移した先で足したタスクは、移したタスクより大きい番号になる", async () => {
    await move();

    const { rows } = await dest.execute(
      `INSERT INTO "Task" ("title", "projectId", "assigneeId", "kind", "updatedAt") VALUES ('足したタスク', 1, 1, 'NEW', '${UPDATED}') RETURNING "id"`,
    );
    expect(Number(rows[0].id)).toBeGreaterThan(12);
  });
});
