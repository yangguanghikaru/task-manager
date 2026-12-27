// アプリのログインのうち、Google に固有の部分（ADR-029）。カレンダー連携（google-oauth.ts）とは別の流れで、
// 本人の確認（OpenID Connect）だけに使う。メールアドレスは受け取らない
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { AUTH_ENDPOINT } from "./google-oauth";

const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

/**
 * Google が ID トークンの署名に使う公開鍵。使うときに取りに行き、しばらく覚えておく（jose が行う）。
 * ここで作るだけでは、通信しない
 */
export const googlePublicKeys: JWTVerifyGetKey = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);

/** Google のログインの画面へ移る URL を作る。複数のアカウントがあっても選べるように、毎回選ばせる */
export function buildLoginUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: "code",
    scope: "openid",
    prompt: "select_account",
    state: params.state,
    nonce: params.nonce,
  });
  return `${AUTH_ENDPOINT}?${query.toString()}`;
}

/**
 * ID トークン（ログインした人を示す、Google の署名つきのデータ）を確かめ、アカウントの番号（sub）を返す。
 * 署名・発行元・宛先（aud）・期限・nonce（このログインのために作った値か）のどれかが違えば null
 */
export async function verifyIdToken(
  idToken: string,
  options: {
    clientId: string;
    nonce: string;
    getKey: JWTVerifyGetKey;
    now?: Date;
  },
): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(idToken, options.getKey, {
      algorithms: ["RS256"],
      issuer: ISSUERS,
      audience: options.clientId,
      requiredClaims: ["exp", "sub"],
      currentDate: options.now,
    });
    if (options.nonce === "" || payload.nonce !== options.nonce) return null;
    return payload.sub || null;
  } catch {
    return null;
  }
}
