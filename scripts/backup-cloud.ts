// 公開版の DB（Turso）と添付（Vercel Blob）を、BACKUP_DIR の下の cloud-<日時> のフォルダに複製する（ADR-029）。
// 公開版からは読むだけで、書かない。
// 使い方：.env.turso に接続先と鍵、.env に BACKUP_DIR を書いて、リポジトリの直下で npm run backup-cloud
import "dotenv/config";
import { mkdir, rmdir } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@libsql/client";
import { get } from "@vercel/blob";
import { copyAttachments, copyDatabase } from "../src/lib/cloud-backup";
import { formatBackupFolderName } from "../src/lib/date";
import { resolveDbConfig } from "../src/lib/db-config";
import { loadCloudEnv, safeErrorText } from "./cloud-env";

// 添付1つを待つ時間。タスク スケジューラから動かすので、止まったままにしない
const BLOB_TIMEOUT_MS = 60_000;

async function fetchBlob(
  name: string,
  token: string,
): Promise<Uint8Array | null> {
  const result = await get(name, {
    access: "private",
    token,
    abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
  });
  if (result === null || result.stream === null) return null;
  return new Uint8Array(await new Response(result.stream).arrayBuffer());
}

async function main(): Promise<number> {
  const backupDir = process.env.BACKUP_DIR;
  if (backupDir === undefined || backupDir.trim() === "") {
    console.error(
      "BACKUP_DIR が指定されていません。.env に複製先の親フォルダを書いてください（.env.example を参照）",
    );
    return 1;
  }
  const env = await loadCloudEnv();
  if (env === null) return 1;

  // 同じ分に2回実行したときは、上書きしないように失敗させる（recursive にしない）
  const target = path.join(
    path.resolve(backupDir),
    `cloud-${formatBackupFolderName(new Date())}`,
  );
  await mkdir(path.dirname(target), { recursive: true });
  try {
    await mkdir(target);
  } catch (e) {
    if (e instanceof Error && "code" in e && e.code === "EEXIST") {
      console.error(
        `同じ日時のフォルダがもうあります：${target}（1分以上あけて、もう一度実行してください）`,
      );
      return 1;
    }
    throw e;
  }

  const dbPath = path.join(target, "cloud.db");
  let counts: Record<string, number>;
  try {
    const source = createClient(resolveDbConfig(env));
    try {
      counts = await copyDatabase(source, dbPath);
    } finally {
      source.close();
    }
  } catch (e) {
    // 読めなかっただけなら、フォルダは空なので消す。作りかけのファイルがあれば、消さずに知らせる
    // （libsql は close() のあともファイルを開いたままにすることがあり、すぐには消せない）
    const removed = await rmdir(target).then(
      () => true,
      () => false,
    );
    if (!removed) {
      console.error(`作りかけの複製が残っています。使わないこと：${target}`);
    }
    throw e;
  }

  console.log(`複製先：${target}`);
  for (const [table, count] of Object.entries(counts)) {
    console.log(`${table}：${count} 行`);
  }

  // 添付の一覧は、複製した DB から読む（DB と添付の時点をそろえるため）
  const copy = createClient({ url: `file:${dbPath.replaceAll("\\", "/")}` });
  try {
    const result = await copyAttachments(
      copy,
      path.join(target, "uploads"),
      env.BLOB_READ_WRITE_TOKEN,
      fetchBlob,
    );
    if (result.kind === "no_token") {
      console.error(
        ".env.turso に BLOB_READ_WRITE_TOKEN がないので、添付を複製できませんでした（DB は複製しました）",
      );
      return 1;
    }
    console.log(`添付：${result.copied} 件`);
    if (result.failedIds.length > 0) {
      console.error(
        `添付を ${result.failedIds.length} 件複製できませんでした（id：${result.failedIds.join(", ")}）`,
      );
      return 1;
    }
  } finally {
    copy.close();
  }
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e) => {
    console.error(`公開版のバックアップに失敗しました：${safeErrorText(e)}`);
    process.exitCode = 1;
  },
);
