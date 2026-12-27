import { connection, NextResponse, type NextRequest } from "next/server";
import { resolveAuthConfig } from "@/lib/auth-config";
import { completeLogin } from "@/lib/auth-login";
import {
  createSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth-session";
import { readGoogleConfig } from "@/lib/google-account";
import {
  LOGIN_NONCE_COOKIE,
  LOGIN_STATE_COOKIE,
  loginCookieOptions,
  redirectToHome,
} from "../login-cookies";

// Google のログインの画面から戻ってくる先（ADR-029）。成功なら / へ、失敗なら /login?error=… へ移る。
// 移る先は、request.url ではなく設定のオリジンから作る（サーバーの置き方で変わらないようにするため）
export async function GET(request: NextRequest) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const auth = resolveAuthConfig(process.env);
  if (auth === null) return redirectToHome();

  const result = await completeLogin(
    auth,
    readGoogleConfig(),
    request.nextUrl.searchParams,
    {
      state: request.cookies.get(LOGIN_STATE_COOKIE)?.value,
      nonce: request.cookies.get(LOGIN_NONCE_COOKIE)?.value,
    },
  );

  const response = NextResponse.redirect(
    result.ok
      ? `${auth.origin}/`
      : `${auth.origin}/login?error=${result.error}`,
  );
  if (result.ok) {
    response.cookies.set(
      SESSION_COOKIE,
      await createSessionToken(auth.secret, result.sub),
      sessionCookieOptions(auth.origin),
    );
  }
  // 成功でも失敗でも、途中の cookie を消す
  const expired = loginCookieOptions(auth.origin, 0);
  response.cookies.set(LOGIN_STATE_COOKIE, "", expired);
  response.cookies.set(LOGIN_NONCE_COOKIE, "", expired);
  return response;
}
