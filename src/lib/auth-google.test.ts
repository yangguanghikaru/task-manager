import { generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { buildLoginUrl, verifyIdToken } from "@/lib/auth-google";

// 番号や ID は架空の値。鍵はテストの中で作り、Google にはつながない
const CLIENT_ID = "dummy-client-id";
const SUB = "100000000000000000001";
const NONCE = "dummy-nonce";
const NOW = new Date("2026-12-27T00:00:00Z");

type KeyPair = Awaited<ReturnType<typeof generateKeyPair>>;
let google: KeyPair;
let other: KeyPair;

beforeAll(async () => {
  google = await generateKeyPair("RS256");
  other = await generateKeyPair("RS256");
});

// 正しい ID トークンを作る。changes で一部を変える（undefined にすると、その項目が入らない）
function idToken(
  changes: Record<string, unknown> = {},
  key: KeyPair = google,
): Promise<string> {
  const now = NOW.getTime() / 1000;
  return new SignJWT({
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    sub: SUB,
    nonce: NONCE,
    iat: now,
    exp: now + 3600,
    ...changes,
  })
    .setProtectedHeader({ alg: "RS256" })
    .sign(key.privateKey);
}

const verify = (token: string) =>
  verifyIdToken(token, {
    clientId: CLIENT_ID,
    nonce: NONCE,
    getKey: async () => google.publicKey,
    now: NOW,
  });

describe("verifyIdToken", () => {
  it("I1 正しければ sub を返す", async () => {
    expect(await verify(await idToken())).toBe(SUB);
  });

  it("I2 aud が違えば null", async () => {
    expect(await verify(await idToken({ aud: "other-client" }))).toBeNull();
  });

  it("I3 iss が違えば null", async () => {
    expect(
      await verify(await idToken({ iss: "https://example.test" })),
    ).toBeNull();
  });

  it("I4 nonce が違う・なければ null", async () => {
    expect(await verify(await idToken({ nonce: "other" }))).toBeNull();
    expect(await verify(await idToken({ nonce: undefined }))).toBeNull();
  });

  it("I5 期限切れなら null", async () => {
    const past = NOW.getTime() / 1000 - 1;
    expect(await verify(await idToken({ exp: past }))).toBeNull();
  });

  it("I6 別の鍵で署名したものは null", async () => {
    expect(await verify(await idToken({}, other))).toBeNull();
  });
});

describe("buildLoginUrl", () => {
  it("L1 ログインの URL の形", () => {
    const redirectUri = "https://example.test/api/auth/callback";
    const url = new URL(
      buildLoginUrl({
        clientId: CLIENT_ID,
        redirectUri,
        state: "st1",
        nonce: NONCE,
      }),
    );
    expect(url.origin + url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    const params = url.searchParams;
    expect(params.get("scope")).toBe("openid");
    expect(params.get("state")).toBe("st1");
    expect(params.get("nonce")).toBe(NONCE);
    expect(params.get("redirect_uri")).toBe(redirectUri);
    expect(params.has("access_type")).toBe(false);
  });
});
