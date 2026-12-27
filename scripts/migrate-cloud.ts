// 公開版の DB（Turso）に、prisma/migrations/ のまだ流していないものを流す（ADR-029）。
// 使い方：.env.turso に接続先と鍵を書いて、リポジトリの直下で npm run migrate-cloud
import { readFile } from "node:fs/promises";
import { createClient } from "@libsql/client";
import { parse } from "dotenv";
import { applyMigrations } from "../src/lib/cloud-migrations";
import { resolveDbConfig } from "../src/lib/db-config";

const ENV_FILE = ".env.turso";

// 出力に出してはいけない値（URL・ホスト名・鍵）。接続の失敗の文に入ることがあるので、出す前に伏せる
let secrets: string[] = [];

async function main(): Promise<number> {
  // process.env は見ない。同じ名前の環境変数や .env があっても、.env.turso の値だけを使う
  const env = parse(await readFile(ENV_FILE, "utf8"));
  const rawUrl = env.DATABASE_URL ?? "";
  secrets = [
    rawUrl,
    rawUrl.replace(/^[a-z]+:\/\//i, "").split(/[/?]/)[0],
    env.DATABASE_AUTH_TOKEN ?? "",
  ].filter((value) => value !== "");

  // ローカルの DB に流さないため
  if (!rawUrl.startsWith("libsql://")) {
    console.error(
      `${ENV_FILE} の DATABASE_URL は libsql:// で始まる URL にしてください`,
    );
    return 1;
  }

  const client = createClient(resolveDbConfig(env));
  try {
    const { applied, skippedCount } = await applyMigrations(
      client,
      "prisma/migrations",
    );
    for (const name of applied) console.log(name);
    console.log(`新しく ${applied.length} 件、前に流した分 ${skippedCount} 件`);
  } finally {
    client.close();
  }
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e) => {
    let message = e instanceof Error ? e.message : String(e);
    for (const secret of secrets) message = message.replaceAll(secret, "***");
    console.error(message);
    process.exitCode = 1;
  },
);
