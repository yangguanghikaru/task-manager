// DB（dev.db）と添付のフォルダ（uploads/）を、BACKUP_DIR の下の日時のフォルダに複製する（ADR-012。週1回、手動）。
// 使い方：.env に BACKUP_DIR を書いて、リポジトリの直下で npm run backup。古いバックアップは手で消す
import "dotenv/config";
import { cp, mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import Database from "better-sqlite3";
import { formatBackupFolderName } from "../src/lib/date";
import { formatFileSize } from "../src/lib/file-size";

async function main(): Promise<number> {
  const backupDir = process.env.BACKUP_DIR;
  if (backupDir === undefined || backupDir.trim() === "") {
    console.error(
      "BACKUP_DIR が指定されていません。.env に複製先の親フォルダを書いてください（.env.example を参照）",
    );
    return 1;
  }

  // DB の場所は src/lib/prisma.ts と同じ読み方。"file:" を外して、リポジトリの直下からのパスにする
  const dbUrl = process.env.DATABASE_URL ?? "file:./dev.db";
  const dbPath = path.resolve(dbUrl.replace(/^file:/, ""));
  const uploadsDir = path.resolve("uploads");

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

  // DB は、ファイルのコピーではなく backup() で作る。開発サーバーが動いている間も、正しい中身で複製できる
  const dbBackupPath = path.join(target, path.basename(dbPath));
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    await db.backup(dbBackupPath);
  } finally {
    db.close();
  }

  // uploads/ はフォルダごと複製する。なければ、空のフォルダを作るだけ
  const uploadsBackupPath = path.join(target, "uploads");
  try {
    await cp(uploadsDir, uploadsBackupPath, { recursive: true });
  } catch (e) {
    if (!(e instanceof Error && "code" in e && e.code === "ENOENT")) throw e;
    await mkdir(uploadsBackupPath);
  }

  const dbSize = (await stat(dbBackupPath)).size;
  const fileCount = (
    await readdir(uploadsBackupPath, { recursive: true, withFileTypes: true })
  ).filter((entry) => entry.isFile()).length;

  console.log(`複製先：${target}`);
  console.log(
    `DB：${path.basename(dbPath)}（${formatFileSize(dbSize)}、${dbSize} バイト）`,
  );
  console.log(`uploads/：${fileCount} ファイル`);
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
