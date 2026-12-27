// Google との連携（OAuth 2.0 の認可コードフロー）のうち、通信をしない部分（ADR-028）。
// Prisma も fetch も使わない。通信は src/lib/google-client.ts で行う

// 求める権限（スコープ）。書き込みはアプリが作ったカレンダーだけ、読み取りは自分のカレンダーの予定だけ
export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.app.created",
  "https://www.googleapis.com/auth/calendar.events.owned.readonly",
] as const;

// アプリのログイン（auth-google.ts）でも使う
export const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";

/**
 * Google の同意画面へ移る URL を作る。
 * access_type=offline と prompt=consent で、毎回リフレッシュトークンを受け取る
 * （Google はリフレッシュトークンを最初の同意のときにしか返さないため）
 */
export function buildAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: "code",
    scope: GOOGLE_CALENDAR_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state: params.state,
  });
  return `${AUTH_ENDPOINT}?${query.toString()}`;
}

/**
 * cookie に入れた state と、Google から戻ってきた state が同じか（CSRF 対策）。
 * どちらかが空・ないときは false
 */
export function isValidState(
  cookieValue: string | null | undefined,
  queryValue: string | null | undefined,
): boolean {
  return (
    typeof cookieValue === "string" &&
    typeof queryValue === "string" &&
    cookieValue !== "" &&
    cookieValue === queryValue
  );
}

export type TokenResult =
  | {
      ok: true;
      accessToken: string;
      refreshToken: string | null;
      scope: string | null;
    }
  | { ok: false; error: string };

// JSON を読んだ値から、文字列の項目を取り出す。なければ null（アプリのログインでも使う）
export function stringField(json: unknown, key: string): string | null {
  if (typeof json !== "object" || json === null) return null;
  const value = (json as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

/**
 * トークンの応答（JSON を読んだ値）を、使う形にする。
 * error があれば、その文字列で失敗にする。access_token が文字列でなければ失敗
 */
export function parseTokenResponse(json: unknown): TokenResult {
  const error = stringField(json, "error");
  if (error !== null) {
    return { ok: false, error };
  }
  const accessToken = stringField(json, "access_token");
  if (accessToken === null) {
    return { ok: false, error: "invalid_response" };
  }
  return {
    ok: true,
    accessToken,
    refreshToken: stringField(json, "refresh_token"),
    scope: stringField(json, "scope"),
  };
}

/**
 * 応答の error が invalid_grant か（リフレッシュトークンが切れた・取り消された）
 */
export function isInvalidGrant(json: unknown): boolean {
  return stringField(json, "error") === "invalid_grant";
}

/**
 * 許可されたスコープ（半角空白区切り）に入っていない、求めるスコープを、定数の順で返す。
 * granted が null なら全部
 */
export function missingScopes(granted: string | null): string[] {
  const grantedSet = new Set(
    (granted ?? "").split(" ").filter((s) => s !== ""),
  );
  return GOOGLE_CALENDAR_SCOPES.filter((s) => !grantedSet.has(s));
}
