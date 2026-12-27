import { UnsecuredJWT } from "jose";
import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/auth-session";

// 鍵と番号は架空の値
const SECRET = "dummy-secret-dummy-secret-dummy-secret";
const SUB = "100000000000000000001";
const CONFIG = { secret: SECRET, allowedSub: SUB };
const NOW = new Date("2026-12-27T00:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const after = (ms: number) => new Date(NOW.getTime() + ms);

describe("セッション", () => {
  it("T1 作ったものをすぐ検証すると true", async () => {
    const token = await createSessionToken(SECRET, SUB, NOW);
    expect(await verifySessionToken(token, CONFIG, NOW)).toBe(true);
  });

  it("T2 30日の1秒前は true、30日ちょうどは false", async () => {
    const token = await createSessionToken(SECRET, SUB, NOW);
    expect(
      await verifySessionToken(token, CONFIG, after(30 * DAY - 1000)),
    ).toBe(true);
    expect(await verifySessionToken(token, CONFIG, after(30 * DAY))).toBe(
      false,
    );
  });

  it("T3 別の鍵で署名したものは false", async () => {
    const other = "other-secret-other-secret-other-secret";
    const token = await createSessionToken(other, SUB, NOW);
    expect(await verifySessionToken(token, CONFIG, NOW)).toBe(false);
  });

  it("T4 許可する番号と違う sub は false", async () => {
    const token = await createSessionToken(
      SECRET,
      "100000000000000000002",
      NOW,
    );
    expect(await verifySessionToken(token, CONFIG, NOW)).toBe(false);
  });

  it("T5 許可する番号がなければ false", async () => {
    const token = await createSessionToken(SECRET, SUB, NOW);
    expect(
      await verifySessionToken(token, { ...CONFIG, allowedSub: null }, NOW),
    ).toBe(false);
  });

  it("T6 署名なし（alg none）のトークンは false", async () => {
    const token = new UnsecuredJWT({})
      .setIssuer("task-manager")
      .setSubject(SUB)
      .setIssuedAt(NOW)
      .setExpirationTime(after(30 * DAY))
      .encode();
    expect(await verifySessionToken(token, CONFIG, NOW)).toBe(false);
  });

  it.each([
    { note: "空文字", token: "" },
    { note: "でたらめな文字", token: "abc.def.ghi" },
    { note: "cookie なし", token: undefined },
  ])("T7 $note は false", async ({ token }) => {
    expect(await verifySessionToken(token, CONFIG, NOW)).toBe(false);
  });
});
