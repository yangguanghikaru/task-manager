import { isSecureOrigin } from "@/lib/auth-session";

// ログインの途中だけ使う cookie（ADR-029）。login で入れ、callback で照合して消す
export const LOGIN_STATE_COOKIE = "login_state"; // 自分が始めたログインかを確かめる値
export const LOGIN_NONCE_COOKIE = "login_nonce"; // ID トークンが、このログインのものかを確かめる値

// 有効期間（秒）。10分を超えたら、もう一度やり直す
export const LOGIN_COOKIE_SECONDS = 600;

// 消すときも同じ path を指定しないと、ブラウザから消えない
export function loginCookieOptions(origin: string, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/api/auth",
    maxAge,
    secure: isSecureOrigin(origin),
  } as const;
}

/** ログインなしの設定（自分の PC）のとき。オリジンの設定がないので、同じサイトの中の相対の URL で移る */
export const redirectToHome = () =>
  new Response(null, { status: 307, headers: { Location: "/" } });
