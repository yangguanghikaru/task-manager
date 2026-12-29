// 内閣府「国民の祝日」の CSV を取りに行き、Holiday を全件の洗い替えで保存する（ADR-025）。
// 使い方：リポジトリの直下で npm run import-holidays（手元の DB）か npm run import-holidays-cloud（公開版の DB。--cloud を付けて動かす）。
// タスク スケジューラからは scripts/import-holidays.bat を月1回起動する
import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { MIN_DATE } from "../src/lib/date";
import { DB_BUSY_TIMEOUT_MS, resolveDbConfig } from "../src/lib/db-config";
import { buildHolidayRows } from "../src/lib/holiday-import";
import { loadCloudEnv, safeErrorText } from "./cloud-env";

const CSV_URL = "https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv";
const TIMEOUT_MS = 30_000;

async function main(): Promise<number> {
  // 入れる先。--cloud を付けたときだけ .env.turso の DB、付けなければ .env の DB
  const isCloud = process.argv.includes("--cloud");
  const env = isCloud ? await loadCloudEnv() : process.env;
  if (env === null) return 1;

  // 1. CSV を取りに行く（30秒でタイムアウト。200 以外は失敗）
  const res = await fetch(CSV_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status !== 200) {
    console.error(`祝日の CSV を取得できませんでした（HTTP ${res.status}）`);
    return 1;
  }

  // 2. Shift_JIS から文字列にする。読めないバイトがあれば例外（fatal）
  const text = new TextDecoder("shift_jis", { fatal: true }).decode(
    await res.arrayBuffer(),
  );

  // 3. DB に入れる行を作る（0件や同じ日付の重複は、ここで例外になり、DB は変わらない）
  const rows = buildHolidayRows(text, MIN_DATE);

  // 4. 1つのトランザクションで、全部消してから全部入れる（どちらかが失敗すれば、元のまま）
  // DB の場所と Client の作り方は src/lib/prisma.ts と同じ
  const adapter = new PrismaLibSql({
    ...resolveDbConfig(env),
    timeout: DB_BUSY_TIMEOUT_MS,
  });
  const prisma = new PrismaClient({ adapter });
  try {
    const importedAt = new Date();
    await prisma.$transaction([
      prisma.holiday.deleteMany(),
      prisma.holiday.createMany({
        data: rows.map((row) => ({ ...row, importedAt })),
      }),
    ]);
  } finally {
    await prisma.$disconnect();
  }

  // 5. 件数と範囲を出す（"YYYY-MM-DD" は文字列の大小がそのまま日付の前後。ADR-015）
  const dates = rows.map((row) => row.date).sort();
  console.log(
    `${isCloud ? "公開版の DB" : "手元の DB"} に、祝日を ${rows.length} 件取り込みました（${dates[0]}〜${dates[dates.length - 1]}）`,
  );
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e) => {
    console.error(`祝日の取り込みに失敗しました：${safeErrorText(e)}`);
    process.exitCode = 1;
  },
);
