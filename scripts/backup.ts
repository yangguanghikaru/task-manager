// DB（dev.db）と添付のフォルダ（uploads/）と作業メモ（docs/dev-log/。あるときだけ）を、
// BACKUP_DIR の下の日時のフォルダに複製する（ADR-012。週1回、手動）。
// 使い方：.env に BACKUP_DIR を書いて、リポジトリの直下で npm run backup。古いバックアップは手で消す
import "dotenv/config";
import { cp, mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@libsql/client";
import { formatBackupFolderName } from "../src/lib/date";
import { DB_BUSY_TIMEOUT_MS, resolveDbConfig } from "../src/lib/db-config";
import { formatFileSize } from "../src/lib/file-size";

// フォルダごと複製する。元のフォルダがなければ、何も作らずに false を返す
async function copyFolder(from: string, to: string): Promise<boolean> {
  try {
    await cp(from, to, { recursive: true });
    return true;
  } catch (e) {
    if (e instanceof Error && "code" in e && e.code === "ENOENT") return false;
    throw e;
  }
}

// フォルダの中のファイルの数（下のフォルダも含む）
async function countFiles(dir: string): Promise<number> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).length;
}

// ファイルがあるか。フォルダーは、ないのと同じに扱う
async function isFile(target: string): Promise<boolean> {
  try {
    return (await stat(target)).isFile();
  } catch (e) {
    if (e instanceof Error && "code" in e && e.code === "ENOENT") return false;
    throw e;
  }
}

async function main(): Promise<number> {
  const backupDir = process.env.BACKUP_DIR;
  if (backupDir === undefined || backupDir.trim() === "") {
    console.error(
      "BACKUP_DIR が指定されていません。.env に複製先の親フォルダを書いてください（.env.example を参照）",
    );
    return 1;
  }

  // 複製できるのは、手元のファイルの DB だけ。鍵の有無より先に確かめる
  const rawUrl = process.env.DATABASE_URL;
  if (rawUrl && !rawUrl.startsWith("file:")) {
    console.error(
      "複製できるのは手元の DB だけです。公開版は npm run backup-cloud を使ってください",
    );
    return 1;
  }

  // DB の場所は src/lib/prisma.ts と同じ読み方。"file:" を外して、リポジトリの直下からのパスにする
  const { url } = resolveDbConfig(process.env);
  const dbPath = path.resolve(url.replace(/^file:/, ""));
  // libsql は、ないファイルを開くと空の DB を作ってしまうので、つなぐ前に確かめる
  if (!(await isFile(dbPath))) {
    console.error(`DB のファイルがありません：${dbPath}`);
    return 1;
  }
  const uploadsDir = path.resolve("uploads");
  const devLogDir = path.resolve("docs/dev-log");

  // 日本時間の日時のフォルダ。同じ分に2回実行したときは、上書きしないように失敗させる（recursive にしない）
  const target = path.join(
    path.resolve(backupDir),
    formatBackupFolderName(new Date()),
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

  // DB は、ファイルのコピーではなく VACUUM INTO で作る。開発サーバーが動いている間も、正しい中身で複製できる
  const dbBackupPath = path.join(target, path.basename(dbPath));
  const db = createClient({ url, timeout: DB_BUSY_TIMEOUT_MS });
  try {
    await db.execute("VACUUM INTO ?", [dbBackupPath]);
  } finally {
    db.close();
  }

  // uploads/ はフォルダごと複製する。なければ、空のフォルダを作るだけ
  const uploadsBackupPath = path.join(target, "uploads");
  if (!(await copyFolder(uploadsDir, uploadsBackupPath))) {
    await mkdir(uploadsBackupPath);
  }

  // 作業メモは Git に入れていないので、ここで複製する。なければ（クローンしただけのときなど）、何も作らない
  const devLogBackupPath = path.join(target, "dev-log");
  const hasDevLog = await copyFolder(devLogDir, devLogBackupPath);

  const dbSize = (await stat(dbBackupPath)).size;
  const uploadsCount = await countFiles(uploadsBackupPath);
  const devLogCount = hasDevLog ? await countFiles(devLogBackupPath) : 0;

  console.log(`複製先：${target}`);
  console.log(
    `DB：${path.basename(dbPath)}（${formatFileSize(dbSize)}、${dbSize} バイト）`,
  );
  console.log(`uploads/：${uploadsCount} ファイル`);
  console.log(`作業メモ：${devLogCount} ファイル`);
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e) => {
    console.error("バックアップに失敗しました", e);
    process.exitCode = 1;
  },
);
