// 公開版の DB（Turso）に、prisma/migrations/ のまだ流していないものを流す（ADR-029）。
// 使い方：.env.turso に接続先と鍵を書いて、リポジトリの直下で npm run migrate-cloud
import { createClient } from "@libsql/client";
import { applyMigrations } from "../src/lib/cloud-migrations";
import { resolveDbConfig } from "../src/lib/db-config";
import { loadCloudEnv, safeErrorText } from "./cloud-env";

async function main(): Promise<number> {
  const env = await loadCloudEnv();
  if (env === null) return 1;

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
    console.error(safeErrorText(e));
    process.exitCode = 1;
  },
);
