import { connection, NextResponse, type NextRequest } from "next/server";
import { withAuth } from "@/lib/api-auth";
import { readOrigin } from "@/lib/auth-config";
import { isValidState } from "@/lib/google-oauth";
import {
  connectGoogleAccount,
  GOOGLE_CONFIG_MISSING,
  readGoogleConfig,
} from "@/lib/google-account";
import { STATE_COOKIE, stateCookieOptions } from "../state-cookie";

// Google の同意画面から戻ってくる先（ADR-028）。結果は /settings?tab=google&google=… で伝える（S6 の Google カレンダーのタブが開く）。
// 失敗の理由は URL に入れず、サーバーの console に種類だけ出す（コードやトークンは出さない）
export const GET = withAuth(async function GET(request: NextRequest) {
  // リクエストのたびに実行する（ADR-017）
  await connection();

  const config = readGoogleConfig();
  if (config === null) {
    return Response.json({ error: GOOGLE_CONFIG_MISSING }, { status: 500 });
  }

  // 公開版では request.url のホスト名が localhost になることがあるので、設定の URL から作る（ADR-029）
  const origin = readOrigin(config.redirectUri);
  const params = request.nextUrl.searchParams;
  const result = await handleCallback(
    config,
    params,
    request.cookies.get(STATE_COOKIE)?.value,
  );

  // どの場合も、最後に state の cookie を消す
  const response = NextResponse.redirect(
    new URL(`/settings?tab=google&google=${result}`, origin),
  );
  response.cookies.set(STATE_COOKIE, "", stateCookieOptions(origin, 0));
  return response;
});

async function handleCallback(
  config: NonNullable<ReturnType<typeof readGoogleConfig>>,
  params: URLSearchParams,
  cookieState: string | undefined,
): Promise<"connected" | "denied" | "error"> {
  // 同意の画面で拒否したとき
  if (params.get("error") !== null) return "denied";

  if (!isValidState(cookieState, params.get("state"))) {
    console.warn("[google/callback] 連携に失敗：state_mismatch");
    return "error";
  }

  const code = params.get("code");
  if (code === null || code === "") {
    console.warn("[google/callback] 連携に失敗：missing_code");
    return "error";
  }

  const failure = await connectGoogleAccount(config, code);
  if (failure !== null) {
    console.warn(`[google/callback] 連携に失敗：${failure}`);
    return "error";
  }
  return "connected";
}
