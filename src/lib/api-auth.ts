import { connection, type NextRequest } from "next/server";
import { resolveAuthConfig } from "./auth-config";
import { unauthorizedResponse } from "./auth-gate";
import { SESSION_COOKIE, verifySessionToken } from "./auth-session";

/**
 * API の関数を包み、ログインしていなければ、中の処理を呼ばずに 401 を返す（ADR-029）。
 * 入口（src/proxy.ts）でも止めるが、それには頼らず、ここでも cookie を確かめる
 * （入口の設定を間違えたり、入口を通らずに呼ばれたりしても、データを出さないため）。
 * 使い方：export const GET = withAuth(async function GET(request, { params }) { … })
 * ログインなしの設定（自分の PC）では、そのまま中の処理を呼ぶ
 */
export function withAuth<Context>(
  handler: (
    request: NextRequest,
    context: Context,
  ) => Response | Promise<Response>,
): (request: NextRequest, context: Context) => Promise<Response> {
  return async (request, context) => {
    // ログインの判定は、いつもリクエストのたびに行う。build のときには動かさない（ADR-017）
    await connection();

    const auth = resolveAuthConfig(process.env);
    if (auth !== null) {
      const token = request.cookies.get(SESSION_COOKIE)?.value;
      if (!(await verifySessionToken(token, auth))) {
        return unauthorizedResponse();
      }
    }
    return handler(request, context);
  };
}
