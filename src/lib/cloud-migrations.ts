// prisma/migrations/ のうち、まだ流していないものを DB に流す（ADR-029）。
// prisma migrate deploy は libsql:// を受け付けないので、公開版の DB（Turso）にはこれを使う
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Client } from "@libsql/client";
import { splitSqlStatements } from "./sql-statements";

export type MigrationResult = { applied: string[]; skippedCount: number };

export async function applyMigrations(
  client: Client,
  migrationsDir: string,
): Promise<MigrationResult> {
  await client.execute(
    'CREATE TABLE IF NOT EXISTS "_cloud_migrations" ("name" TEXT NOT NULL PRIMARY KEY, "appliedAt" TEXT NOT NULL)',
  );
  const { rows } = await client.execute(
    'SELECT "name" FROM "_cloud_migrations"',
  );
  const done = new Set(rows.map((row) => String(row.name)));

  // フォルダーの名前は日時で始まるので、名前の順が、作った順になる
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const applied: string[] = [];
  for (const name of names) {
    if (done.has(name)) continue;
    try {
      const sql = await readFile(
        path.join(migrationsDir, name, "migration.sql"),
        "utf8",
      );
      // migrate() は、全部の文を1つのトランザクションで流す。記録も一緒に流すので、
      // 途中で失敗したら、表も記録も、流す前のままになる
      await client.migrate([
        ...splitSqlStatements(sql),
        {
          sql: 'INSERT INTO "_cloud_migrations" ("name", "appliedAt") VALUES (?, ?)',
          args: [name, new Date().toISOString()],
        },
      ]);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      throw new Error(`マイグレーション ${name} に失敗しました：${reason}`, {
        cause: e,
      });
    }
    applied.push(name);
  }
  return { applied, skippedCount: names.length - applied.length };
}
