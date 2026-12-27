// ログインしていることを示すセッション（ADR-029）。DB には持たず、署名つきのトークン（JWT）を cookie に入れる。
// 署名と検証は jose に任せる。全部のログインを無効にしたいときは、AUTH_SECRET を変える
import { jwtVerify, SignJWT } from "jose";
import type { AuthConfig } from "./auth-config";

export const SESSION_COOKIE = "session";

const SESSION_SECONDS = 30 * 24 * 60 * 60; // 30日。使っても延ばさない
const ISSUER = "task-manager";
const ALGORITHM = "HS256";

const toKey = (secret: string) => new TextEncoder().encode(secret);

export function createSessionToken(
  secret: string,
  sub: string,
  now: Date = new Date(),
): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuer(ISSUER)
    .setSubject(sub)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + SESSION_SECONDS)
    .sign(toKey(secret));
}

/** 正しいセッションか。どんな失敗も false にする（例外にしない） */
export async function verifySessionToken(
  token: string | undefined,
  config: Pick<AuthConfig, "secret" | "allowedSub">,
  now: Date = new Date(),
): Promise<boolean> {
  if (!token || config.allowedSub === null) return false;
  try {
    await jwtVerify(token, toKey(config.secret), {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      subject: config.allowedSub,
      requiredClaims: ["iat", "exp"],
      currentDate: now,
    });
    return true;
  } catch {
    return false;
  }
}

/** cookie を https のときだけ送らせるか。ログインの途中で使う cookie も、同じ決まりにする */
export const isSecureOrigin = (origin: string) => origin.startsWith("https:");

export function sessionCookieOptions(origin: string) {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
    secure: isSecureOrigin(origin),
  } as const;
}
