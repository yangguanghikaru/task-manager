// ログインしていない人を、どの道でどう止めるか（ADR-029）。src/proxy.ts で使う。通信も環境変数も使わない

// ログインしていなくても開ける道。ログインの途中で使うものだけ。
// 前の部分が同じ道（/login/x など）まで開かないように、完全に同じかで判定する
const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/callback"];

export const isApiPath = (pathname: string) =>
  pathname === "/api" || pathname.startsWith("/api/");

/** pass：通す、login：/login へ移す（画面）、unauthorized：401 を返す（API） */
export type Access = "pass" | "login" | "unauthorized";

export function decideAccess(
  pathname: string,
  { loginRequired, loggedIn }: { loginRequired: boolean; loggedIn: boolean },
): Access {
  if (!loginRequired || loggedIn || PUBLIC_PATHS.includes(pathname)) {
    return "pass";
  }
  return isApiPath(pathname) ? "unauthorized" : "login";
}

/** ログインしていないときの API の返事。入口（proxy）と withAuth で同じものを返す */
export const unauthorizedResponse = () =>
  Response.json({ error: "ログインしてください" }, { status: 401 });
