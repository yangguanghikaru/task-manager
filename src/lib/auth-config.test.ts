import { describe, expect, it } from "vitest";
import { resolveAuthConfig } from "@/lib/auth-config";

// 鍵と番号は架空の値
const SECRET = "dummy-secret-dummy-secret-dummy-secret";
const SUB = "100000000000000000001";
const FULL = {
  VERCEL: "1",
  AUTH_SECRET: SECRET,
  AUTH_GOOGLE_SUB: SUB,
  GOOGLE_REDIRECT_URI: "https://example.test/api/google/callback",
};

describe("resolveAuthConfig", () => {
  it("A1 何もなければ、ログインなし", () => {
    expect(resolveAuthConfig({})).toBeNull();
  });

  it("A2 全部あれば、ログインあり。オリジンは GOOGLE_REDIRECT_URI のもの", () => {
    expect(resolveAuthConfig(FULL)).toEqual({
      secret: SECRET,
      allowedSub: SUB,
      origin: "https://example.test",
    });
  });

  it("A3 VERCEL だけなら例外", () => {
    expect(() => resolveAuthConfig({ VERCEL: "1" })).toThrow();
  });

  it("A4 AUTH_GOOGLE_SUB だけなら例外", () => {
    expect(() => resolveAuthConfig({ AUTH_GOOGLE_SUB: SUB })).toThrow();
  });

  it("A5 AUTH_SECRET が31文字なら例外。文に値が入らない", () => {
    const short = "s".repeat(31);
    let message = "";
    try {
      resolveAuthConfig({ ...FULL, AUTH_SECRET: short });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("AUTH_SECRET");
    expect(message).not.toContain(short);
  });

  it("A6 AUTH_GOOGLE_SUB がなければ、ログインあり・許可する番号なし", () => {
    expect(resolveAuthConfig({ ...FULL, AUTH_GOOGLE_SUB: undefined })).toEqual({
      secret: SECRET,
      allowedSub: null,
      origin: "https://example.test",
    });
  });

  it("A7 GOOGLE_REDIRECT_URI だけなければ例外", () => {
    expect(() =>
      resolveAuthConfig({ ...FULL, GOOGLE_REDIRECT_URI: undefined }),
    ).toThrow();
  });
});
