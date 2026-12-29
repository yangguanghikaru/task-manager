import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";

// connection() は、Next.js がリクエストを処理している間しか呼べないので、何もしない関数に替える
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
// 本物の DB には触れない（同意を断った場合を使うので、DB も Google も呼ばれない）
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

it("R1 移る先は、要求の URL ではなく、GOOGLE_REDIRECT_URI のオリジンから作る", async () => {
  // ログインなしの設定にする
  vi.stubEnv("AUTH_SECRET", "");
  vi.stubEnv("AUTH_GOOGLE_SUB", "");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("GOOGLE_CLIENT_ID", "dummy-client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "dummy-secret");
  vi.stubEnv(
    "GOOGLE_REDIRECT_URI",
    "https://tasks.example.com/api/google/callback",
  );

  const response = await GET(
    new NextRequest(
      "http://localhost:3000/api/google/callback?error=access_denied",
    ),
    undefined,
  );

  expect(response.headers.get("location")).toBe(
    "https://tasks.example.com/settings?tab=google&google=denied",
  );
});
