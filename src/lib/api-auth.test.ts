import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withAuth } from "@/lib/api-auth";
import { createSessionToken } from "@/lib/auth-session";

// connection() は、Next.js がリクエストを処理している間しか呼べないので、何もしない関数に替える
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

// 鍵と番号は架空の値
const SECRET = "dummy-secret-dummy-secret-dummy-secret";
const SUB = "100000000000000000001";

const context = { params: Promise.resolve({ id: "7" }) };
const request = (token?: string) =>
  new NextRequest("https://example.test/api/tasks/7", {
    headers: token === undefined ? {} : { cookie: `session=${token}` },
  });

// 中の処理。受け取った id を返す
const inner = vi.fn(
  async (_request: Request, { params }: typeof context) =>
    new Response(`id=${(await params).id}`, { status: 201 }),
);
const GET = withAuth(inner);

async function expectUnauthorized(response: Response) {
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "ログインしてください" });
  expect(inner).not.toHaveBeenCalled();
}

async function expectInnerResponse(response: Response) {
  expect(response.status).toBe(201);
  expect(await response.text()).toBe("id=7");
}

describe("withAuth", () => {
  beforeEach(() => {
    inner.mockClear();
    // 手元の環境変数に左右されないように、先に空にする
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("AUTH_SECRET", SECRET);
    vi.stubEnv("AUTH_GOOGLE_SUB", SUB);
    vi.stubEnv(
      "GOOGLE_REDIRECT_URI",
      "https://example.test/api/google/callback",
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("W1 cookie なしは 401。中の処理は呼ばれない", async () => {
    await expectUnauthorized(await GET(request(), context));
  });

  it("W2 正しい cookie なら、中の処理の返事がそのまま返る。params も渡る", async () => {
    const token = await createSessionToken(SECRET, SUB);
    await expectInnerResponse(await GET(request(token), context));
  });

  it("W3 別の鍵で署名した cookie は 401。中の処理は呼ばれない", async () => {
    const token = await createSessionToken(
      "other-secret-other-secret-other-secret",
      SUB,
    );
    await expectUnauthorized(await GET(request(token), context));
  });

  it("W4 ログインなしの設定なら、cookie なしでも中の処理の返事が返る", async () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    vi.stubEnv("AUTH_GOOGLE_SUB", undefined);
    await expectInnerResponse(await GET(request(), context));
  });

  it("W5 VERCEL だけの設定なら例外。中の処理は呼ばれない", async () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    vi.stubEnv("AUTH_GOOGLE_SUB", undefined);
    vi.stubEnv("VERCEL", "1");
    await expect(GET(request(), context)).rejects.toThrow();
    expect(inner).not.toHaveBeenCalled();
  });
});
