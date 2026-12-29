// 手元の DB から、選んだ個人のプロジェクトだけを、公開版の DB（Turso）と添付（Vercel Blob）に移す（ADR-029）。
// 手元の DB は読むだけ。日時の形を変えないように、Prisma を通さず、値をそのまま写す
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Client, InStatement, InValue, ResultSet } from "@libsql/client";
import { MAX_ATTACHMENT_SIZE } from "./attachment-validation";
import { isStoredName } from "./cloud-backup";

// 移す表。親が先に来る順（外部キーのため、この順に入れる）と、行を並べる列
const TABLES = [
  { name: "Project", orderBy: '"id"' },
  { name: "Person", orderBy: '"id"' },
  { name: "Task", orderBy: '"id"' },
  { name: "Record", orderBy: '"id"' },
  { name: "Attachment", orderBy: '"id"' },
  { name: "Tag", orderBy: '"id"' },
  { name: "_TagToTask", orderBy: '"A", "B"' },
  { name: "GoogleAccount", orderBy: '"id"' },
] as const;
type TableName = (typeof TABLES)[number]["name"];

type TableRows = {
  name: TableName;
  orderBy: string;
  columns: string[];
  rows: InValue[][];
};

export type MovePlan = {
  tables: TableRows[];
  clearedFixOfCount: number; // 元のタスクを移さないので、fixOfId を null にした件数
  attachments: { id: number; name: string; size: number }[];
};

export type Stopped = { kind: "stopped"; reason: string };
const stopped = (reason: string): Stopped => ({ kind: "stopped", reason });

export type ProjectSummary = {
  id: number;
  name: string;
  category: string;
  taskCount: number;
  recordCount: number;
  attachmentCount: number;
};

/** 手元のプロジェクトの一覧。移すものを選ぶために使う */
export async function listProjects(source: Client): Promise<ProjectSummary[]> {
  const { rows } = await source.execute(
    `SELECT p."id", p."name", p."category",
       count(DISTINCT t."id") AS "tasks", count(DISTINCT r."id") AS "records", count(DISTINCT a."id") AS "attachments"
     FROM "Project" p
     LEFT JOIN "Task" t ON t."projectId" = p."id"
     LEFT JOIN "Record" r ON r."taskId" = t."id"
     LEFT JOIN "Attachment" a ON a."recordId" = r."id"
     GROUP BY p."id" ORDER BY p."id"`,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    category: String(row.category),
    taskCount: Number(row.tasks),
    recordCount: Number(row.records),
    attachmentCount: Number(row.attachments),
  }));
}

function toTableRows(index: number, result: ResultSet): TableRows {
  const { columns } = result;
  return {
    ...TABLES[index],
    columns,
    rows: result.rows.map((row) => columns.map((_, i) => row[i] as InValue)),
  };
}

/**
 * 移す行を手元の DB から読み、移せるかを確かめる（公開版にはつながない）。
 * 移せないときは、理由を返す
 */
export async function planMove(
  source: Client,
  projectIds: number[],
  uploadsDir: string,
): Promise<{ kind: "ok"; plan: MovePlan } | Stopped> {
  // SQL に直接書くので、整数だけを通す
  if (projectIds.length === 0 || !projectIds.every(Number.isSafeInteger)) {
    return stopped("プロジェクトの id を、整数で指定してください");
  }
  const projects = `"id" IN (${projectIds.join(", ")})`;
  const tasks = `SELECT "id" FROM "Task" WHERE "projectId" IN (SELECT "id" FROM "Project" WHERE ${projects})`;
  const records = `SELECT "id" FROM "Record" WHERE "taskId" IN (${tasks})`;
  const where: Record<TableName, string> = {
    Project: projects,
    Person: `"isMe" = 1
      OR "id" IN (SELECT "assigneeId" FROM "Task" WHERE "id" IN (${tasks}))
      OR "id" IN (SELECT "requesterId" FROM "Task" WHERE "id" IN (${tasks}))`,
    Task: `"id" IN (${tasks})`,
    Record: `"id" IN (${records})`,
    Attachment: `"recordId" IN (${records})`,
    Tag: `"id" IN (SELECT "A" FROM "_TagToTask" WHERE "B" IN (${tasks}))`,
    _TagToTask: `"B" IN (${tasks})`,
    GoogleAccount: "1",
  };
  // 1つのトランザクションで読む（途中で書き込みがあっても、中身がずれない）
  const results = await source.batch(
    TABLES.map(
      ({ name, orderBy }) =>
        `SELECT * FROM "${name}" WHERE ${where[name]} ORDER BY ${orderBy}`,
    ),
    "read",
  );
  const [project, , task, , attachment] = results;

  const found = new Set(project.rows.map((row) => Number(row.id)));
  const missing = projectIds.filter((id) => !found.has(id));
  if (missing.length > 0) {
    return stopped(`プロジェクトがありません（id：${missing.join(", ")}）`);
  }
  const work = project.rows.filter((row) => row.category !== "PERSONAL");
  if (work.length > 0) {
    return stopped(
      `業務のプロジェクトは移せません（id：${work.map((row) => row.id).join(", ")}）`,
    );
  }

  const attachments = attachment.rows.map((row) => ({
    id: Number(row.id),
    name: String(row.path),
    size: Number(row.size),
  }));
  for (const file of attachments) {
    const problem = await findFileProblem(file, uploadsDir);
    if (problem !== null) {
      return stopped(`添付（id：${file.id}）${problem}`);
    }
  }

  const tables = results.map((result, i) => toTableRows(i, result));
  const movedTasks = new Set(task.rows.map((row) => Number(row.id)));
  let clearedFixOfCount = 0;
  for (const { name, columns, rows } of tables) {
    if (name === "Task") {
      const fixOf = columns.indexOf("fixOfId");
      for (const row of rows) {
        if (row[fixOf] === null || movedTasks.has(Number(row[fixOf]))) continue;
        row[fixOf] = null;
        clearedFixOfCount += 1;
      }
    }
    // 同じ専用カレンダーを使い続けるために calendarId だけを残す。鍵や同期の記録は移さず、公開版で連携し直す
    if (name === "GoogleAccount") {
      for (const row of rows) {
        columns.forEach((column, i) => {
          if (column !== "id" && column !== "calendarId") row[i] = null;
        });
      }
    }
  }
  return { kind: "ok", plan: { tables, clearedFixOfCount, attachments } };
}

async function findFileProblem(
  { name, size }: { name: string; size: number },
  uploadsDir: string,
): Promise<string | null> {
  if (!isStoredName(name)) return "の保存名が、正しい形ではありません";
  const file = await stat(path.join(uploadsDir, name)).catch(() => null);
  if (file === null || !file.isFile()) {
    return "のファイルが uploads/ にありません";
  }
  if (file.size !== size) return "のファイルの大きさが、DB と違います";
  if (size > MAX_ATTACHMENT_SIZE) return "が 4MB を超えています";
  return null;
}

/** 表ごとの行の数 */
export function countRows(plan: MovePlan): Record<string, number> {
  return Object.fromEntries(
    plan.tables.map(({ name, rows }) => [name, rows.length]),
  );
}

async function findDestProblem(
  source: Client,
  dest: Client,
): Promise<string | null> {
  const from = await source.execute(
    'SELECT "migration_name" FROM "_prisma_migrations" WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL ORDER BY 1',
  );
  const to = await dest.execute(
    'SELECT "name" FROM "_cloud_migrations" ORDER BY 1',
  );
  const names = (result: ResultSet) =>
    result.rows.map((row) => String(row[0])).join("\n");
  if (names(from) !== names(to)) {
    return "手元と公開版で、流したマイグレーションが違います（npm run migrate-cloud を確かめてください）";
  }
  const used = await findUsedTables(dest);
  if (used.length > 0) {
    return `公開版の DB に、もう行があります（${used.join("、")}）`;
  }
  return null;
}

// 移す表のうち、もう行があるもの
async function findUsedTables(dest: Client): Promise<string[]> {
  const results = await dest.batch(
    TABLES.map(({ name }) => `SELECT count(*) FROM "${name}"`),
    "read",
  );
  return TABLES.filter((_, i) => Number(results[i].rows[0][0]) > 0).map(
    ({ name }) => name,
  );
}

function insertStatements(tables: TableRows[]): InStatement[] {
  const statements: InStatement[] = [];
  for (const { name, columns, rows } of tables) {
    const sql = `INSERT INTO "${name}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
    // 元のタスク（fixOfId）が、まだ入っていないことがあるので、全部のタスクを入れてから書く
    const fixOf = name === "Task" ? columns.indexOf("fixOfId") : -1;
    for (const row of rows) {
      statements.push({
        sql,
        args: row.map((value, i) => (i === fixOf ? null : value)),
      });
    }
    for (const row of rows) {
      if (fixOf < 0 || row[fixOf] === null) continue;
      statements.push({
        sql: 'UPDATE "Task" SET "fixOfId" = ? WHERE "id" = ?',
        args: [row[fixOf], row[columns.indexOf("id")]],
      });
    }
  }
  return statements;
}

// 移す先を読み直し、移すつもりだった行と違う表の名前を返す
async function findDifferentTables(
  dest: Client,
  tables: TableRows[],
): Promise<string[]> {
  const results = await dest.batch(
    tables.map(
      ({ name, columns, orderBy }) =>
        `SELECT ${columns.map((c) => `"${c}"`).join(", ")} FROM "${name}" ORDER BY ${orderBy}`,
    ),
    "read",
  );
  return tables
    .filter(
      ({ rows }, i) =>
        JSON.stringify(toTableRows(i, results[i]).rows) !==
        JSON.stringify(rows),
    )
    .map(({ name }) => name);
}

export type MoveOptions = {
  source: Client;
  dest: Client;
  projectIds: number[];
  uploadsDir: string;
  blobToken: string | undefined;
  upload: (name: string, bytes: Uint8Array) => Promise<unknown>; // 同じ名前があれば、上書きせずに例外にすること
  remove: (name: string) => Promise<unknown>;
};

export type MoveResult =
  | Stopped // 何も書いていない
  | { kind: "upload_failed"; error: unknown; notRemovedCount: number }
  | { kind: "db_failed"; error: unknown; notRemovedCount: number }
  | { kind: "db_unknown"; error: unknown } // DB に入ったかどうかを、確かめられなかった
  | { kind: "mismatch"; tables: string[] } // 入れたあとの中身が違う
  | {
      kind: "done";
      counts: Record<string, number>;
      clearedFixOfCount: number;
    };

/**
 * 本当に移す。全部を確かめてから、添付 → DB の順に書き、最後に読み直して比べる
 */
export async function moveToCloud({
  source,
  dest,
  projectIds,
  uploadsDir,
  blobToken,
  upload,
  remove,
}: MoveOptions): Promise<MoveResult> {
  const planned = await planMove(source, projectIds, uploadsDir);
  if (planned.kind === "stopped") return planned;
  const { plan } = planned;
  if (plan.attachments.length > 0 && !blobToken) {
    return stopped("添付があるのに、BLOB_READ_WRITE_TOKEN がありません");
  }
  const problem = await findDestProblem(source, dest);
  if (problem !== null) return stopped(problem);

  // 上げたファイルを消し、消せなかった件数を返す
  const uploaded: string[] = [];
  const removeUploaded = async () => {
    let failed = 0;
    for (const name of uploaded) {
      try {
        await remove(name);
      } catch {
        failed += 1;
      }
    }
    return failed;
  };

  try {
    for (const { name } of plan.attachments) {
      await upload(name, await readFile(path.join(uploadsDir, name)));
      uploaded.push(name);
    }
  } catch (error) {
    return {
      kind: "upload_failed",
      error,
      notRemovedCount: await removeUploaded(),
    };
  }

  try {
    await dest.batch(insertStatements(plan.tables), "write");
  } catch (error) {
    // 返事だけが届かず、DB には入っていることがある。そのとき添付を消すと、DB だけが残ってしまうので、確かめる
    const used = await findUsedTables(dest).catch(() => null);
    if (used === null) return { kind: "db_unknown", error };
    if (used.length === 0) {
      return {
        kind: "db_failed",
        error,
        notRemovedCount: await removeUploaded(),
      };
    }
  }

  const different = await findDifferentTables(dest, plan.tables);
  if (different.length > 0) return { kind: "mismatch", tables: different };
  return {
    kind: "done",
    counts: countRows(plan),
    clearedFixOfCount: plan.clearedFixOfCount,
  };
}
