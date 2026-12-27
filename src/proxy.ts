import { NextResponse, type NextRequest } from "next/server";
import { resolveAuthConfig } from "@/lib/auth-config";
import { decideAccess, isApiPath, unauthorizedResponse } from "@/lib/auth-gate";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth-session";
import { isAllowedRequestOrigin } from "@/lib/request-origin";

// すべての画面と API の前に動く入口。
// 1. API への、ほかのサイトからの書き込みを断る（判定は request-origin.ts）
// 2. ログインありの設定なら、ログインしていない人を止める（判定は auth-gate.ts。ADR-029）
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    isApiPath(pathname) &&
    !isAllowedRequestOrigin(
      request.method,
      request.headers.get("origin"),
      request.headers.get("host"),
    )
  ) {
    return Response.json(
      { error: "ほかのサイトからの操作は受け付けません" },
      { status: 403 },
    );
  }

  // 設定が足りないときの例外は、つかまえない（500 で止まり、だれにも開かない）
  const auth = resolveAuthConfig(process.env);
  if (auth === null) return;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const access = decideAccess(pathname, {
    loginRequired: true,
    loggedIn: await verifySessionToken(token, auth),
  });
  if (access === "unauthorized") return unauthorizedResponse();
  if (access === "login") return NextResponse.redirect(`${auth.origin}/login`);
  // 何も返さなければ、そのまま画面や Route Handler へ進む
}

export const config = {
  // 画面の部品（JavaScript・CSS・画像の変換）とアイコンを除く、全部の道。
  // build のときに読まれるので、変数を使わずに直接書く
  matcher: "/((?!_next/static/|_next/image$|favicon\\.ico$).*)",
};
