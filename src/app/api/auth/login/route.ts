import { connection, NextResponse } from "next/server";
import { resolveAuthConfig } from "@/lib/auth-config";
import { buildLoginUrl } from "@/lib/auth-google";
import { loginRedirectUri } from "@/lib/auth-login";
import { readGoogleConfig } from "@/lib/google-account";
import {
  LOGIN_COOKIE_SECONDS,
  LOGIN_NONCE_COOKIE,
  LOGIN_STATE_COOKIE,
  loginCookieOptions,
  redirectToHome,
} from "../login-cookies";

// Google のログインの画面へ移る（ADR-029）。state と nonce を作って cookie に入れ、callback で照合する
export async function GET() {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const auth = resolveAuthConfig(process.env);
  if (auth === null) return redirectToHome();

  const google = readGoogleConfig();
  if (google === null) {
    console.warn("[auth] ログインに失敗：google_config_missing");
    return NextResponse.redirect(`${auth.origin}/login?error=error`);
  }

  const state = crypto.randomUUID();
  const nonce = crypto.randomUUID();
  const response = NextResponse.redirect(
    buildLoginUrl({
      clientId: google.clientId,
      redirectUri: loginRedirectUri(auth.origin),
      state,
      nonce,
    }),
  );
  const options = loginCookieOptions(auth.origin, LOGIN_COOKIE_SECONDS);
  response.cookies.set(LOGIN_STATE_COOKIE, state, options);
  response.cookies.set(LOGIN_NONCE_COOKIE, nonce, options);
  return response;
}
