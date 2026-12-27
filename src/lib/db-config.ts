// DB の接続先を、環境変数から決める（ADR-029）。DB にはつながない

// DB がほかの処理（祝日のバッチなど）でロックされているときに、空くのを待つ時間（ミリ秒）。
// libsql の既定は 0 で、待たずに失敗する。手元のファイルにつなぐときだけ効く
export const DB_BUSY_TIMEOUT_MS = 5_000;

export type DbConfig = { url: string; authToken: string | undefined };

export function resolveDbConfig(
  env: Record<string, string | undefined>,
): DbConfig {
  // 既定の場所は決めない。公開版で設定を忘れたときに、黙って空の DB を使わないようにする
  const url = env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL がありません");

  // 鍵が要るのは Turso だけ。例外の文はログに残るので、URL と鍵の値を入れない
  const authToken = env.DATABASE_AUTH_TOKEN || undefined;
  if (!url.startsWith("file:") && authToken === undefined) {
    throw new Error("DATABASE_AUTH_TOKEN がありません");
  }

  return { url, authToken };
}
