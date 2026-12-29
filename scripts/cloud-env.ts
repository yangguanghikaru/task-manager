// 公開版（Turso・Vercel Blob）につなぐスクリプトの共通の処理（ADR-029）。
// 設定は .env.turso だけから読み、接続先と鍵を、画面にもログにも出さない
import { readFile } from "node:fs/promises";
import { parse } from "dotenv";

export const CLOUD_ENV_FILE = ".env.turso";

// 出力に出してはいけない値（URL・ホスト名・鍵）。接続の失敗の文に入ることがあるので、出す前に伏せる
let secrets: string[] = [];

/**
 * .env.turso を読む。DATABASE_URL が libsql:// で始まらなければ、理由を出して null を返す。
 * process.env は見ない。同じ名前の環境変数や .env があっても、.env.turso の値だけを使う
 */
export async function loadCloudEnv(): Promise<Record<string, string> | null> {
  const env = parse(await readFile(CLOUD_ENV_FILE, "utf8"));
  const rawUrl = env.DATABASE_URL ?? "";
  secrets = [
    rawUrl,
    rawUrl.replace(/^[a-z]+:\/\//i, "").split(/[/?]/)[0],
    env.DATABASE_AUTH_TOKEN ?? "",
    env.BLOB_READ_WRITE_TOKEN ?? "",
  ].filter((value) => value !== "");

  // ローカルの DB とまちがえないため
  if (!rawUrl.startsWith("libsql://")) {
    console.error(
      `${CLOUD_ENV_FILE} の DATABASE_URL は libsql:// で始まる URL にしてください`,
    );
    return null;
  }
  return env;
}

/** 例外を、接続先と鍵を *** に伏せた文にする。例外のオブジェクトは、そのまま出力に渡さない */
export function safeErrorText(e: unknown): string {
  let message = e instanceof Error ? e.message : String(e);
  for (const secret of secrets) message = message.replaceAll(secret, "***");
  return message;
}
