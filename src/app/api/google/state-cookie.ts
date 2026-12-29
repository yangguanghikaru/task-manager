import { isSecureOrigin } from "@/lib/auth-session";

// 連携の CSRF 対策で使う state の cookie（ADR-028）。connect で入れ、callback で照合して消す
export const STATE_COOKIE = "google_oauth_state";

// cookie を送るのは /api/google の下だけにする。消すときも同じ path を指定しないと、ブラウザから消えない
export function stateCookieOptions(origin: string, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/api/google",
    maxAge,
    secure: isSecureOrigin(origin),
  } as const;
}

// state の有効期間（秒）。同意の画面で10分を超えたら、もう一度やり直す
export const STATE_MAX_AGE = 600;
