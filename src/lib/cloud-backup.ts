// 公開版の DB（Turso）と添付（Vercel Blob）を、手元のファイルに複製する（ADR-029）。元のほうには書かない
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient, type Client, type InStatement } from "@libsql/client";

// 複製では空にする列。古いバックアップから同期するのを防ぎ、連携の鍵を PC に残さないため。
// 戻したあとは、連携し直す
const CLEARED_COLUMNS: Record<string, string[]> = {
  GoogleAccount: ["refreshToken", "syncLockOwner", "syncLockUntil"],
};

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

type Snapshot = {
  schema: string[]; // 表とインデックスを作る SQL
  tables: { name: string; columns: string[]; rows: unknown[][] }[];
  sequences: { name: string; seq: number }[]; // 自動の番号の続き
};

// 1つの読み取りのトランザクションの中で、全部読む（途中で書き込みがあっても、中身がずれない）
async function readSnapshot(source: Client): Promise<Snapshot> {
  const tx = await source.transaction("read");
  try {
    // sqlite_ で始まるものは、SQLite が自分で作る。表を先に並べる（インデックスは、表がないと作れない）
    const master = await tx.execute(
      `SELECT "type", "name", "sql" FROM sqlite_master
       WHERE "type" IN ('table', 'index') AND "sql" IS NOT NULL AND substr("name", 1, 7) <> 'sqlite_'
       ORDER BY "type" = 'index', rowid`,
    );
    const names = master.rows
      .filter((row) => row.type === "table")
      .map((row) => String(row.name));
    const [sequence, ...results] = await tx.batch([
      'SELECT "name", "seq" FROM sqlite_sequence',
      ...names.map((name) => `SELECT * FROM ${quote(name)} ORDER BY rowid`),
    ]);
    return {
      schema: master.rows.map((row) => String(row.sql)),
      tables: results.map((result, i) => ({
        name: names[i],
        columns: result.columns,
        rows: result.rows.map((row) => result.columns.map((_, n) => row[n])),
      })),
      sequences: sequence.rows.map((row) => ({
        name: String(row.name),
        seq: Number(row.seq),
      })),
    };
  } finally {
    tx.close();
  }
}

function insertStatements({ schema, tables, sequences }: Snapshot) {
  const statements: InStatement[] = [...schema];
  for (const { name, columns, rows } of tables) {
    const cleared = CLEARED_COLUMNS[name] ?? [];
    const sql = `INSERT INTO ${quote(name)} (${columns.map(quote).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
    for (const row of rows) {
      const args = row.map((value, i) =>
        cleared.includes(columns[i]) ? null : value,
      );
      statements.push({ sql, args: args as (string | number | null)[] });
    }
  }
  // 行を入れたときに自動で入った番号を、元の番号に置き換える（消した行の番号を、もう一度使わないため）
  statements.push("DELETE FROM sqlite_sequence");
  for (const { name, seq } of sequences) {
    statements.push({
      // libsql は number を小数として渡すので、整数に直す
      sql: "INSERT INTO sqlite_sequence (name, seq) VALUES (?, CAST(? AS INTEGER))",
      args: [name, seq],
    });
  }
  return statements;
}

/**
 * DB を、新しいファイル targetPath に複製し、表ごとの行の数を返す。
 * 複製が壊れていないか（外部キーと、ファイルの整合性）まで確かめ、だめなら例外にする
 */
export async function copyDatabase(
  source: Client,
  targetPath: string,
): Promise<Record<string, number>> {
  // 読めなかったときにファイルを残さないよう、先に全部読む
  const snapshot = await readSnapshot(source);

  const target = createClient({
    url: `file:${targetPath.replaceAll("\\", "/")}`,
  });
  try {
    // migrate() は、外部キーの確認を止めて、全部を1つのトランザクションで流す（親と子の表の順を気にしなくてよい）
    await target.migrate(insertStatements(snapshot));

    const broken = await target.execute("PRAGMA foreign_key_check");
    if (broken.rows.length > 0) {
      throw new Error(
        `複製した DB に、つながりの切れた行が ${broken.rows.length} 件あります`,
      );
    }
    const integrity = await target.execute("PRAGMA integrity_check");
    if (integrity.rows.length !== 1 || integrity.rows[0][0] !== "ok") {
      throw new Error("複製した DB のファイルが壊れています");
    }
  } finally {
    target.close();
  }
  return Object.fromEntries(
    snapshot.tables.map(({ name, rows }) => [name, rows.length]),
  );
}

// 保存名の形（<UUID>.png など）。区切り文字・ドライブ名・.. を通さない
export const isStoredName = (name: string) =>
  /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/.test(name);

export type CopyAttachmentsResult =
  { kind: "done"; copied: number; failedIds: number[] } | { kind: "no_token" }; // 添付があるのに、鍵がない

/**
 * 複製した DB（db）の Attachment を1つずつ fetchFile で取り、uploadsDir に書く。
 * 1つ失敗しても残りは続け、失敗した id を返す
 */
export async function copyAttachments(
  db: Client,
  uploadsDir: string,
  token: string | undefined,
  fetchFile: (name: string, token: string) => Promise<Uint8Array | null>,
): Promise<CopyAttachmentsResult> {
  await mkdir(uploadsDir, { recursive: true });
  const { rows } = await db.execute(
    'SELECT "id", "path", "size" FROM "Attachment" ORDER BY "id"',
  );
  if (rows.length === 0) return { kind: "done", copied: 0, failedIds: [] };
  if (!token) return { kind: "no_token" };

  let copied = 0;
  const failedIds: number[] = [];
  for (const row of rows) {
    const name = String(row.path);
    try {
      if (!isStoredName(name)) throw new Error("保存名の形ではない");
      const bytes = await fetchFile(name, token);
      if (bytes?.length !== Number(row.size)) throw new Error("大きさが違う");
      // wx：同じ名前のファイルがあれば、上書きせずに失敗にする
      await writeFile(path.join(uploadsDir, name), bytes, { flag: "wx" });
      copied += 1;
    } catch {
      // 例外の文には URL や名前が入ることがあるので、id だけを残す
      failedIds.push(Number(row.id));
    }
  }
  return { kind: "done", copied, failedIds };
}
