// Google から戻ってきたあとの、ログインの手順（ADR-029）。route.ts を薄くするため、ここに置く。
// ログには失敗の種類だけを出す。コード・トークン・鍵は、ログにも返す値にも入れない
import type { AuthConfig } from "./auth-config";
import { googlePublicKeys, verifyIdToken } from "./auth-google";
import { exchangeCode, type GoogleClientConfig } from "./google-client";
import { isValidState, stringField } from "./google-oauth";

// 失敗の種類。/login?error=… に入れる
export type LoginError = "denied" | "forbidden" | "error";

export type LoginResult =
  { ok: true; sub: string } | { ok: false; error: LoginError };

/** ログインの戻り先。カレンダー連携の戻り先（GOOGLE_REDIRECT_URI）とは別で、Google にも両方を登録する */
export const loginRedirectUri = (origin: string) =>
  `${origin}/api/auth/callback`;

function fail(reason: string): LoginResult {
  console.warn(`[auth] ログインに失敗：${reason}`);
  return { ok: false, error: "error" };
}

export async function completeLogin(
  auth: AuthConfig,
  google: GoogleClientConfig | null,
  params: URLSearchParams,
  cookies: { state: string | undefined; nonce: string | undefined },
): Promise<LoginResult> {
  // 自分が始めたログインの続きかを、先に確かめる
  if (!isValidState(cookies.state, params.get("state"))) {
    return fail("state_mismatch");
  }
  const error = params.get("error");
  if (error === "access_denied") return { ok: false, error: "denied" };
  if (error !== null) return fail("google_error");

  const code = params.get("code");
  if (!code) return fail("missing_code");
  if (!cookies.nonce) return fail("missing_nonce");
  if (google === null) return fail("google_config_missing");

  const response = await exchangeCode(
    { ...google, redirectUri: loginRedirectUri(auth.origin) },
    code,
  );
  const idToken = stringField(response.json, "id_token");
  if (response.status !== 200 || idToken === null) {
    return fail("token_exchange_failed");
  }

  const sub = await verifyIdToken(idToken, {
    clientId: google.clientId,
    nonce: cookies.nonce,
    getKey: googlePublicKeys,
  });
  if (sub === null) return fail("invalid_id_token");

  if (sub !== auth.allowedSub) {
    // 最初の設定で、自分の番号（AUTH_GOOGLE_SUB に入れる値）を知るために出す。画面と URL には出さない
    console.warn(`[auth] 許可していないアカウント：sub=${sub}`);
    return { ok: false, error: "forbidden" };
  }
  return { ok: true, sub };
}
