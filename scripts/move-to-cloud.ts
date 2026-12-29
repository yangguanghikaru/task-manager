// 手元の DB から、選んだ個人のプロジェクトだけを公開版（Turso・Vercel Blob）に移す（ADR-029。1回だけ使う）。
// 手元の DB と uploads/ は変えない。リポジトリの直下で動かす。
//   npx tsx scripts/move-to-cloud.ts            手元のプロジェクトの一覧を出すだけ
//   npx tsx scripts/move-to-cloud.ts 8          id 8 を移すときの件数を出すだけ（id は2つ以上も書ける）
//   npx tsx scripts/move-to-cloud.ts 8 --run    本当に移す
import "dotenv/config";
import { stat } from "node:fs/promises";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { del, put } from "@vercel/blob";
import {
  countRows,
  listProjects,
  moveToCloud,
  planMove,
  type MoveResult,
} from "../src/lib/cloud-move";
import { DB_BUSY_TIMEOUT_MS, resolveDbConfig } from "../src/lib/db-config";
import { loadCloudEnv, safeErrorText } from "./cloud-env";

const BLOB_TIMEOUT_MS = 60_000;
const UPLOADS_DIR = path.resolve("uploads");
const USAGE =
  "使い方：npx tsx scripts/move-to-cloud.ts [プロジェクトの id …] [--run]";

function printCounts(
  counts: Record<string, number>,
  clearedFixOfCount: number,
): void {
  for (const [table, count] of Object.entries(counts)) {
    console.log(`${table}：${count} 行`);
  }
  console.log(
    `元のタスクを移さないので、つながりを外すタスク：${clearedFixOfCount} 件`,
  );
}

async function printProjects(source: Client): Promise<number> {
  for (const project of await listProjects(source)) {
    const category = project.category === "PERSONAL" ? "個人" : "業務";
    console.log(
      `${project.id}：${project.name}（${category}。タスク ${project.taskCount}、記録 ${project.recordCount}、添付 ${project.attachmentCount}）`,
    );
  }
  return 0;
}

async function printPlan(source: Client, ids: number[]): Promise<number> {
  const planned = await planMove(source, ids, UPLOADS_DIR);
  if (planned.kind === "stopped") {
    console.error(`移せません：${planned.reason}`);
    return 1;
  }
  printCounts(countRows(planned.plan), planned.plan.clearedFixOfCount);
  console.log(
    "件数を出しただけで、何も移していません（公開版の側は、--run のときに確かめる）",
  );
  return 0;
}

async function run(source: Client, projectIds: number[]): Promise<number> {
  const env = await loadCloudEnv();
  if (env === null) return 1;
  const token = env.BLOB_READ_WRITE_TOKEN || undefined;
  const dest = createClient(resolveDbConfig(env));
  try {
    const result = await moveToCloud({
      source,
      dest,
      projectIds,
      uploadsDir: UPLOADS_DIR,
      blobToken: token,
      // 同じ名前のファイルがあれば、put が例外にする（上書きしない）
      upload: (name, bytes) =>
        put(name, Buffer.from(bytes), {
          access: "private",
          token,
          allowOverwrite: false,
          abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
        }),
      remove: (name) => del(name, { token }),
    });
    return printResult(result);
  } finally {
    dest.close();
  }
}

function printResult(result: MoveResult): number {
  switch (result.kind) {
    case "done":
      printCounts(result.counts, result.clearedFixOfCount);
      console.log("公開版に移し、全部の行が同じことを確かめました");
      return 0;
    case "stopped":
      console.error(`何も書かずに止めました：${result.reason}`);
      return 1;
    case "upload_failed":
    case "db_failed":
      console.error(
        `${result.kind === "db_failed" ? "DB に入れられませんでした" : "添付を上げられませんでした"}：${safeErrorText(result.error)}`,
      );
      console.error(
        `DB には1行も入っていません。上げた添付のうち、消せなかったもの：${result.notRemovedCount} 件`,
      );
      return 1;
    case "db_unknown":
      console.error(
        `DB に入ったかどうかを確かめられませんでした：${safeErrorText(result.error)}`,
      );
      console.error(
        "上げた添付は残しています。もう一度動かす前に、公開版の DB の中身を確かめてください",
      );
      return 1;
    case "mismatch":
      console.error(
        `移しましたが、中身が手元と違う表があります：${result.tables.join("、")}`,
      );
      return 1;
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const isRun = args.includes("--run");
  const idArgs = args.filter((arg) => arg !== "--run");
  if (
    !idArgs.every((arg) => /^[1-9]\d*$/.test(arg)) ||
    (isRun && idArgs.length === 0)
  ) {
    console.error(USAGE);
    return 1;
  }
  const ids = [...new Set(idArgs.map(Number))];

  const { url } = resolveDbConfig(process.env);
  if (!url.startsWith("file:")) {
    console.error("移す元は、手元のファイルの DB（file:）だけです");
    return 1;
  }
  // libsql は、ないファイルを開くと空の DB を作ってしまうので、つなぐ前に確かめる
  const dbPath = path.resolve(url.replace(/^file:/, ""));
  const dbFile = await stat(dbPath).catch(() => null);
  if (dbFile === null || !dbFile.isFile()) {
    console.error(`DB のファイルがありません：${dbPath}`);
    return 1;
  }

  const source = createClient({ url, timeout: DB_BUSY_TIMEOUT_MS });
  try {
    if (ids.length === 0) return await printProjects(source);
    if (!isRun) return await printPlan(source, ids);
    return await run(source, ids);
  } finally {
    source.close();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e) => {
    console.error(`移す処理に失敗しました：${safeErrorText(e)}`);
    process.exitCode = 1;
  },
);
