// アプリのログインの設定を、環境変数から決める（ADR-029）。例外の文はログに残るので、値を入れない

const MIN_SECRET_LENGTH = 32;

export type AuthConfig = {
  secret: string; // cookie の署名の鍵
  allowedSub: string | null; // 許可する Google アカウントの番号。null なら、だれも通さない
  origin: string; // 公開版のオリジン（https:// からホスト名まで）
};

/**
 * null は「ログインなし」（自分の PC。鍵も番号もなく、Vercel の上でもないとき）。
 * 設定が足りないときは例外にする。設定を忘れたまま、だれでも開ける状態にしないため。
 * 番号だけがないときは例外にしない（最初に自分の番号をログで調べるため。その間は、だれも通さない）
 */
export function resolveAuthConfig(
  env: Record<string, string | undefined>,
): AuthConfig | null {
  const secret = env.AUTH_SECRET;
  const allowedSub = env.AUTH_GOOGLE_SUB || null;

  if (!secret) {
    if (!env.VERCEL && allowedSub === null) return null;
    throw new Error("AUTH_SECRET がありません");
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`AUTH_SECRET は${MIN_SECRET_LENGTH}文字以上にしてください`);
  }
  return { secret, allowedSub, origin: readOrigin(env.GOOGLE_REDIRECT_URI) };
}

/** GOOGLE_REDIRECT_URI から、アプリのオリジンを取り出す。URL の形でなければ例外にする */
export function readOrigin(redirectUri: string | undefined): string {
  if (!redirectUri) throw new Error("GOOGLE_REDIRECT_URI がありません");
  // new URL の例外には、渡した値が入るので、先に確かめる
  if (!/^https?:\/\//.test(redirectUri) || !URL.canParse(redirectUri)) {
    throw new Error("GOOGLE_REDIRECT_URI が URL の形になっていません");
  }
  return new URL(redirectUri).origin;
}
